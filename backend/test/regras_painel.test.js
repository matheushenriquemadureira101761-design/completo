// Regras de plano e de entrada mudadas pela equipe no painel: valem na hora, sem versão nova do app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
const hoje = agoraLocal('America/Cuiaba').data;
let app; let pessoa;
const salvar = (r) => app.api('POST', '/admin/regras', r, null, EQUIPE);
const PADRAO = { testeDias: 7, testeLiberaBasico: true, limiteOfertas: 3, limitePedidos: 3, midiaNoGratuito: true, cadastroAberto: true, basicoParaTodosAte: null };

before(async () => {
  app = await subirApp();
  await consulta("DELETE FROM configuracoes WHERE chave = 'regras'");
  pessoa = await app.entrar('(66) 99999-4101', 'fornecedor', 'Pessoa do Gratuito');
});
after(async () => { await consulta("DELETE FROM configuracoes WHERE chave = 'regras'"); app.servidor.close(); await pool.end(); });

async function entrarNova(numero, nome) {
  const c = await app.api('POST', '/auth/codigo', { whatsapp: numero, canal: 'whatsapp' });
  const v = await app.api('POST', '/auth/verificar', { whatsapp: numero, codigo: c.dados._codigoTeste });
  return app.api('POST', '/auth/concluir', { passe: v.dados.passe, perfil: 'oferece', nome, cidade: 'Nova Xavantina', uf: 'MT', aceiteTermos: true, idade: 40, plataforma: 'android' });
}

test('o painel exige a chave e, sem escolha, valem as decisões de sempre', async () => {
  assert.equal((await app.api('GET', '/admin/regras')).status, 404);
  assert.equal((await app.api('POST', '/admin/regras', PADRAO)).status, 404);
  const r = (await app.api('GET', '/admin/regras', null, null, EQUIPE)).dados;
  assert.deepEqual(r.atual, PADRAO);
  const me = (await app.api('GET', '/me', null, pessoa.token)).dados;
  assert.equal(me.plano, 'gratuito');
  assert.deepEqual(me.limites, { ofertasAtivas: 3, pedidosAtivos: 3 });
  assert.equal(me.regras.testeDias, 7);
});

test('limite de ofertas do Gratuito vem do painel', async () => {
  assert.equal((await salvar({ ...PADRAO, limiteOfertas: 1 })).status, 200);
  assert.equal((await app.api('GET', '/me', null, pessoa.token)).dados.limites.ofertasAtivas, 1);
  assert.equal((await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Primeiro trator da conta' }, pessoa.token)).status, 201);
  const segundo = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Segundo trator da conta' }, pessoa.token);
  assert.equal(segundo.status, 403);
  assert.equal(segundo.dados.codigo, 'limite_plano');
  assert.equal((await salvar({ ...PADRAO, limiteOfertas: 5 })).status, 200);
  assert.equal((await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Segundo trator da conta' }, pessoa.token)).status, 201);
  await salvar(PADRAO);
});

test('Básico de cortesia por pessoa, até uma data', async () => {
  const sem = await app.api('POST', `/admin/usuarios/${pessoa.id}/basico`, { ate: somarDias(hoje, 10) });
  assert.equal(sem.status, 404, 'exige a chave');
  const r = await app.api('POST', `/admin/usuarios/${pessoa.id}/basico`, { ate: somarDias(hoje, 10) }, null, EQUIPE);
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  assert.equal((await app.api('GET', '/me', null, pessoa.token)).dados.plano, 'basico');
  assert.equal((await app.api('GET', `/admin/usuarios/${pessoa.id}`, null, null, EQUIPE)).dados.basicoAte.slice(0, 10), somarDias(hoje, 10));
  await app.api('POST', `/admin/usuarios/${pessoa.id}/basico`, { ate: somarDias(hoje, -1) }, null, EQUIPE);
  assert.equal((await app.api('GET', '/me', null, pessoa.token)).dados.plano, 'gratuito', 'data passada = acabou');
  await app.api('POST', `/admin/usuarios/${pessoa.id}/basico`, { ate: null }, null, EQUIPE);
  assert.equal((await app.api('POST', `/admin/usuarios/${pessoa.id}/basico`, { ate: '31/12/2026' }, null, EQUIPE)).status, 400);
});

test('promoção: Básico para todos até uma data', async () => {
  assert.equal((await salvar({ ...PADRAO, basicoParaTodosAte: somarDias(hoje, 5) })).status, 200);
  assert.equal((await app.api('GET', '/me', null, pessoa.token)).dados.plano, 'basico');
  await salvar({ ...PADRAO, basicoParaTodosAte: somarDias(hoje, -1) });
  assert.equal((await app.api('GET', '/me', null, pessoa.token)).dados.plano, 'gratuito');
  assert.equal((await salvar({ ...PADRAO, basicoParaTodosAte: 'amanhã' })).status, 400);
  await salvar(PADRAO);
});

test('dias de teste e "teste libera o Básico" valem para quem se cadastra depois', async () => {
  await salvar({ ...PADRAO, testeDias: 3 });
  const a = await entrarNova('(66) 99999-4102', 'Pessoa Com Três Dias');
  assert.equal(a.status, 200, JSON.stringify(a.dados));
  const ma = (await app.api('GET', '/me', null, a.dados.token)).dados;
  assert.equal(ma.situacao.diasRestantes, 3);
  assert.equal(ma.plano, 'basico');

  await salvar({ ...PADRAO, testeLiberaBasico: false });
  assert.equal((await app.api('GET', '/me', null, a.dados.token)).dados.plano, 'gratuito', 'no teste só vale o Gratuito');

  await salvar({ ...PADRAO, testeDias: 0 });
  const b = await entrarNova('(66) 99999-4103', 'Pessoa Sem Teste');
  assert.equal((await app.api('GET', '/me', null, b.dados.token)).dados.plano, 'gratuito');
  await salvar(PADRAO);
});

test('pausar cadastros novos não tranca quem já tem conta', async () => {
  await salvar({ ...PADRAO, cadastroAberto: false });
  const nova = await entrarNova('(66) 99999-4104', 'Pessoa Nova Barrada');
  assert.equal(nova.status, 403);
  assert.equal(nova.dados.codigo, 'cadastro_fechado');
  const velha = await entrarNova('(66) 99999-4101', 'Pessoa do Gratuito');
  assert.equal(velha.status, 200, 'quem já tem conta entra normal');
  await salvar(PADRAO);
  assert.equal((await entrarNova('(66) 99999-4104', 'Pessoa Nova Barrada')).status, 200);
});

test('valores inválidos são recusados e restaurar volta ao padrão', async () => {
  for (const corpo of [
    { ...PADRAO, testeDias: -1 }, { ...PADRAO, testeDias: 99 }, { ...PADRAO, limiteOfertas: 0 }, { ...PADRAO, limitePedidos: 'muitos' },
    { ...PADRAO, cadastroAberto: 'sim' }, { ...PADRAO, midiaNoGratuito: 1 },
  ]) assert.equal((await salvar(corpo)).status, 400, JSON.stringify(corpo));
  await salvar({ ...PADRAO, limiteOfertas: 9 });
  const r = (await app.api('POST', '/admin/regras/restaurar', null, null, EQUIPE)).dados;
  assert.deepEqual(r.atual, PADRAO);
});
