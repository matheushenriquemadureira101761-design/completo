// Painel da equipe: veículos, negócios, rotas e cargas, com moderação (pausar, cancelar) e números novos na visão geral.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let mot; let cli; let veiculo; let rota; let carga; let operacao;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
const hoje = agoraLocal('America/Cuiaba').data;
const trecho = { origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' };
const painel = (metodo, caminho, corpo) => app.api(metodo, `/admin${caminho}`, corpo ?? null, null, EQUIPE);

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, pedidos_carga, interesses_carga, conversas, operacoes, anuncios, orcamentos, chat_bloqueadas RESTART IDENTITY CASCADE');
  mot = await app.entrar('(66) 99999-8001', 'fornecedor', 'Marcos Painel');
  cli = await app.entrar('(66) 99999-8002', 'contratante', 'Lia Painel');
  veiculo = (await app.api('POST', '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Painel', capacidadeKg: 30000 }, mot.token)).dados.id;
  const an = await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de grãos do painel', precoCentavos: 900, unidade: 'km', veiculoId: veiculo }, mot.token);
  const p = await app.api('POST', `/anuncios/${an.dados.id}/orcamentos`, { carga: 'graos', dataDesejada: somarDias(hoje, 3) }, cli.token);
  await app.api('POST', `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 500000 }, mot.token);
  operacao = (await app.api('POST', `/orcamentos/${p.dados.id}/aceitar`, null, cli.token)).dados.operacaoId;
  rota = (await app.api('POST', '/estrada', { veiculoId: veiculo, ...trecho, saida: somarDias(hoje, 6) }, mot.token)).dados.id;
  carga = (await app.api('POST', '/cargas', { carga: 'graos', ...trecho, dataDesejada: somarDias(hoje, 6) }, cli.token)).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('rotas novas do painel só existem com a chave da equipe', async () => {
  for (const c of ['/veiculos', '/negocios', '/rotas', '/cargas']) assert.equal((await app.api('GET', `/admin${c}`)).status, 404, c);
  assert.equal((await app.api('POST', `/admin/veiculos/${veiculo}/pausar`)).status, 404);
});

test('veículos: lista com dono e segmento, busca, e a equipe pausa', async () => {
  const l = (await painel('GET', '/veiculos')).dados;
  assert.equal(l.total, 1);
  assert.equal(l.itens[0].dono, 'Marcos Painel');
  assert.equal(l.itens[0].segmentos, 'Agronegócio');
  assert.equal(l.itens[0].anuncios, 1);
  assert.equal((await painel('GET', '/veiculos?q=randon')).dados.total, 1);
  assert.equal((await painel('GET', '/veiculos?q=inexistente')).dados.total, 0);
  assert.equal((await painel('POST', `/veiculos/${veiculo}/pausar`)).status, 200);
  assert.equal((await painel('POST', `/veiculos/${veiculo}/pausar`)).status, 404, 'já pausado');
  assert.equal((await painel('GET', '/veiculos?status=pausado')).dados.total, 1);
  assert.equal((await app.api('GET', '/veiculos', null, mot.token)).dados.itens[0].status, 'pausado', 'o dono vê que foi pausado');
  await app.api('PATCH', `/veiculos/${veiculo}/status`, { status: 'ativo' }, mot.token);
});

test('negócios: mostra os dois lados, valor e estado, e filtra por estado', async () => {
  const l = (await painel('GET', '/negocios')).dados;
  assert.equal(l.total, 1);
  assert.equal(l.itens[0].id, operacao);
  assert.equal(l.itens[0].estado, 'Contratado');
  assert.equal(l.itens[0].contratante, 'Lia Painel');
  assert.equal(l.itens[0].prestador, 'Marcos Painel');
  assert.equal(l.itens[0].origem, 'Pedido de orçamento');
  assert.match(l.itens[0].valor, /5\.000,00/);
  assert.equal((await painel('GET', '/negocios?estado=concluido')).dados.total, 0);
  await app.api('POST', `/operacoes/${operacao}/iniciar`, { compartilharLocalizacao: true }, mot.token);
  const andamento = (await painel('GET', '/negocios?estado=em_andamento')).dados;
  assert.equal(andamento.total, 1);
  assert.equal(andamento.itens[0].gps, true);
  assert.equal(JSON.stringify(andamento).includes('lat'), false, 'o painel não mostra posição');
});

test('rotas e cargas: a equipe lista e cancela; o dono vê o cancelamento', async () => {
  assert.equal((await painel('GET', '/rotas')).dados.total, 1);
  assert.equal((await painel('GET', '/cargas')).dados.itens[0].carga, 'Grãos');
  assert.equal((await painel('POST', `/rotas/${rota}/cancelar`)).status, 200);
  assert.equal((await painel('POST', `/rotas/${rota}/cancelar`)).status, 404);
  assert.equal((await painel('GET', '/rotas')).dados.total, 0);
  assert.equal((await app.api('GET', '/estrada/minhas', null, mot.token)).dados.itens[0].situacao, 'cancelada');

  // uma oferta pendente é recusada junto com a carga
  await app.api('POST', `/cargas/${carga}/interesse`, { veiculoId: veiculo, valorCentavos: 700000 }, mot.token);
  assert.equal((await painel('GET', '/cargas')).dados.itens[0].ofertas, 1);
  assert.equal((await painel('POST', `/cargas/${carga}/cancelar`)).status, 200);
  assert.equal((await painel('GET', '/cargas')).dados.total, 0);
  assert.equal((await consulta('SELECT status FROM interesses_carga')).rows[0].status, 'recusada');
  assert.equal((await app.api('GET', '/cargas/minhas', null, cli.token)).dados.itens[0].situacao, 'cancelada');
});

test('visão geral ganha os números do movimento', async () => {
  const r = (await painel('GET', '/resumo')).dados;
  for (const k of ['veiculos', 'negociosEmAndamento', 'concluidos30d', 'rotasAtivas', 'cargasAbertas', 'chatPendentes']) assert.equal(typeof r[k], 'number', k);
  assert.equal(r.veiculos, 1);
  assert.equal(r.negociosEmAndamento, 1);
  assert.equal(r.rotasAtivas, 0);
  assert.equal(r.cargasAbertas, 0);
});
