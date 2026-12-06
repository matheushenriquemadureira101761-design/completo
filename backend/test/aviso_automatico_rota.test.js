// Aviso automatico: quem mora perto do trecho recebe sem configurar nada; o primeiro aviso pergunta se quer continuar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let mot; let ana; let rui; let veiculo;
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const caixa = async (t) => (await app.api('GET', '/notificacoes', null, t)).dados;
async function esperar(t, filtro, ms = 3000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { const a = (await caixa(t)).itens.find(filtro); if (a) return a; await new Promise((r) => setTimeout(r, 50)); }
  return null;
}
const rota = (dias) => post(mot.token, '/estrada', { veiculoId: veiculo, origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', saida: somarDias(hoje, dias), desvioKm: 50 });

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, notificacoes, alertas_estrada RESTART IDENTITY CASCADE');
  mot = await app.entrar('(66) 99999-1301', 'fornecedor', 'Marcos Estrada');
  ana = await app.entrar('(66) 99999-1302', 'contratante', 'Ana Moradora');
  rui = await app.entrar('(66) 99999-1303', 'contratante', 'Rui Longe');
  await consulta(`UPDATE usuarios SET cidade = 'São Paulo', uf = 'SP' WHERE id = $1`, [rui.id]);
  veiculo = (await post(mot.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Auto', capacidadeKg: 30000 })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('sem criar alerta nenhum: quem mora perto recebe, com texto e pergunta; quem mora longe não', async () => {
  assert.equal((await rota(3)).status, 201);
  const a = await esperar(ana.token, (n) => n.tipo === 'rota');
  assert.ok(a, 'Ana recebeu sozinha');
  assert.match(a.corpo, /Marcos vai de Querência para Nova Xavantina/);
  assert.match(a.corpo, /orçamento/);
  assert.match(a.corpo, /continuar recebendo/);
  assert.equal(a.pergunta, true);
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal((await caixa(rui.token)).itens.length, 0, 'quem mora longe não recebe');
  assert.equal((await caixa(mot.token)).itens.length, 0, 'o motorista não recebe o próprio aviso');
});

test('responder "continuar" encerra a pergunta; os próximos avisos vêm curtos, no máximo um por dia', async () => {
  const r = await post(ana.token, '/estrada/avisos', { receber: true });
  assert.equal(r.status, 200); assert.equal(r.dados.receber, true); assert.equal(r.dados.perguntado, true);
  assert.equal((await caixa(ana.token)).itens.find((n) => n.tipo === 'rota').pergunta, false, 'a pergunta some depois de responder');
  assert.equal((await rota(4)).status, 201);
  await new Promise((ok) => setTimeout(ok, 400));
  assert.equal((await caixa(ana.token)).itens.filter((n) => n.tipo === 'rota').length, 1, 'no mesmo dia não manda outro');
  await consulta(`UPDATE usuarios SET aviso_rota_em = NOW() - INTERVAL '2 days' WHERE id = $1`, [ana.id]);
  assert.equal((await rota(5)).status, 201);
  const novo = await esperar(ana.token, (n) => n.tipo === 'rota' && n.dados.rotaId === 3);
  assert.ok(novo); assert.doesNotMatch(novo.corpo, /continuar recebendo/); assert.ok(!novo.dados.perguntar);
});

test('quem pediu para parar não recebe mais; dá para ligar de novo', async () => {
  assert.equal((await post(ana.token, '/estrada/avisos', { receber: false })).dados.receber, false);
  await consulta(`UPDATE usuarios SET aviso_rota_em = NULL WHERE id = $1`, [ana.id]);
  const antes = (await caixa(ana.token)).itens.length;
  assert.equal((await rota(6)).status, 201);
  await new Promise((ok) => setTimeout(ok, 400));
  assert.equal((await caixa(ana.token)).itens.length, antes, 'não chegou nada');
  assert.equal((await app.api('GET', '/estrada/avisos', null, ana.token)).dados.receber, false);
  assert.equal((await post(ana.token, '/estrada/avisos', { receber: true })).dados.receber, true);
  assert.equal((await post(ana.token, '/estrada/avisos', {})).dados.codigo, 'receber', 'exige sim ou não');
});
