// Perfil de empresa (logo, fotos, nome da empresa) e o proximo passo do negocio dentro do chat.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let dono; let cli; let anuncio;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 5)]).toString('base64');

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, orcamentos, operacoes, conversas, perfil_fotos RESTART IDENTITY CASCADE');
  dono = await app.entrar('(66) 99999-1901', 'fornecedor', 'Marta Silva');
  cli = await app.entrar('(66) 99999-1902', 'contratante', 'Carlos Produtor');
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp IN ('5566999991901','5566999991902') ON CONFLICT DO NOTHING`);
  anuncio = (await app.api('POST', '/anuncios', ANUNCIO, dono.token)).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('empresa: nome, apresentacao, logo e fotos; o anuncio mostra a empresa em vez da pessoa', async () => {
  assert.equal((await app.api('PATCH', '/me', { nomeEmpresa: 'Transportes Silva Ltda', sobre: 'Frota propria de 6 caminhoes, 20 anos de estrada.' }, dono.token)).status, 200);
  assert.equal((await app.api('PATCH', '/me', { sobre: 'x'.repeat(601) }, dono.token)).status, 400);
  const logo = await app.api('POST', '/me/logo', { base64: png }, dono.token);
  assert.equal(logo.status, 201);
  assert.match(logo.dados.logo, /\/fotos\/l\d+-/);
  assert.equal((await app.api('POST', '/me/logo', { base64: 'lixo' }, dono.token)).status, 400);
  const foto = await app.api('POST', '/me/fotos', { base64: png }, dono.token);
  assert.equal(foto.status, 201);
  const det = (await app.api('GET', `/anuncios/${anuncio}`, null, cli.token)).dados.fornecedor;
  assert.equal(det.nome, 'Transportes Silva Ltda');
  assert.equal(det.empresa, true);
  assert.ok(det.logo);
  assert.equal(det.iniciais, 'TS');
  const lista = (await app.api('GET', '/anuncios?raio=600', null, cli.token)).dados.itens[0];
  assert.equal(lista.fornecedorNome, 'Transportes Silva Ltda');
  assert.ok(lista.fornecedorLogo);
  assert.equal((await app.api('DELETE', `/me/fotos/${foto.dados.id}`, null, dono.token)).status, 200);
});

test('perfil publico: visitante ve; nao mostra WhatsApp nem CNPJ; mostra anuncios e reputacao', async () => {
  const r = await app.api('GET', `/perfis/${dono.id}?cidade=Nova%20Xavantina&uf=MT`);
  assert.equal(r.status, 200);
  assert.equal(r.dados.nome, 'Transportes Silva Ltda');
  assert.equal(r.dados.anuncios.length, 1);
  const texto = JSON.stringify(r.dados);
  assert.equal(/5566999991901|whatsapp|cnpj/i.test(texto), false);
  assert.equal((await app.api('GET', '/perfis/999999', null, cli.token)).status, 404);
  assert.equal((await app.api('GET', '/perfis/abc', null, cli.token)).status, 404);
});

test('chat mostra o proximo passo: pedido, depois negocio com Iniciar para quem presta e Confirmar para quem contratou', async () => {
  const v = (await app.api('POST', '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon', capacidadeKg: 30000 }, dono.token)).dados.id;
  const fr = (await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de graos', precoCentavos: 900, unidade: 'km', veiculoId: v }, dono.token)).dados.id;
  const conv = (await app.api('POST', '/conversas', { anuncioId: fr }, cli.token)).dados.id;
  const ler = async (t) => (await app.api('GET', `/conversas/${conv}/mensagens`, null, t)).dados.negocio;
  assert.equal(await ler(cli.token), null);
  const dia = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const p = await app.api('POST', `/anuncios/${fr}/orcamentos`, { carga: 'graos', dataDesejada: dia, origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' }, cli.token);
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  assert.equal((await ler(cli.token)).tipo, 'pedido');
  assert.equal((await ler(dono.token)).pedido.papel, 'prestador');
  await app.api('POST', `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 800000 }, dono.token);
  const a = await app.api('POST', `/orcamentos/${p.dados.id}/aceitar`, null, cli.token);
  assert.equal(a.status, 200, JSON.stringify(a.dados));
  const doDono = await ler(dono.token);
  assert.equal(doDono.tipo, 'operacao');
  assert.deepEqual(doDono.operacao.acoes, ['iniciar', 'cancelar']);
  assert.equal(doDono.operacao.papel, 'prestador');
  assert.deepEqual((await ler(cli.token)).operacao.acoes, ['cancelar']);
  assert.equal((await app.api('POST', `/operacoes/${a.dados.operacaoId}/iniciar`, { compartilharLocalizacao: true }, dono.token)).status, 200);
  assert.equal((await ler(cli.token)).operacao.estado, 'em_andamento');
  assert.equal((await ler(cli.token)).operacao.compartilhaGps, true);
});
