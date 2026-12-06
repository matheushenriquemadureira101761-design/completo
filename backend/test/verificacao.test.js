// Verificacao de identidade: envio, privacidade do documento, decisao da equipe e selo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let zeca; let carlos; let anuncio;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 7)]).toString('base64');
const adm = (m, c, b) => app.api(m, c, b ?? null, undefined, { 'x-admin-token': process.env.ADMIN_TOKEN });

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE documentos_identidade, anuncios RESTART IDENTITY CASCADE');
  zeca = await app.entrar('(66) 99999-1701', 'fornecedor', 'Zeca Verificado');
  carlos = await app.entrar('(66) 99999-1702', 'contratante', 'Carlos Cliente');
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = '(66) 99999-1701' ON CONFLICT (usuario_id) DO NOTHING`);
  const r = await app.api('POST', '/anuncios', ANUNCIO, zeca.token);
  anuncio = r.dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('documento invalido e tipo errado sao barrados', async () => {
  assert.equal((await app.api('POST', '/me/verificacao', { tipo: 'cnh', foto: 'xxxx' }, zeca.token)).status, 400);
  assert.equal((await app.api('POST', '/me/verificacao', { tipo: 'passaporte', foto: png }, zeca.token)).status, 400);
});

test('envia, fica pendente, so um por vez, e o app nunca recebe o documento de volta', async () => {
  const r = await app.api('POST', '/me/verificacao', { tipo: 'cnh', foto: png }, zeca.token);
  assert.equal(r.status, 201);
  assert.equal(r.dados.ultima.status, 'pendente');
  assert.equal(JSON.stringify(r.dados).includes('documento'), false);
  assert.equal((await app.api('POST', '/me/verificacao', { tipo: 'cnh', foto: png }, zeca.token)).status, 409);
});

test('rotas da equipe exigem o token; documento so aparece para a equipe', async () => {
  assert.equal((await app.api('GET', '/admin/verificacoes', null, zeca.token)).status, 404);
  const lista = await adm('GET', '/admin/verificacoes');
  assert.equal(lista.status, 200);
  assert.equal(lista.dados.itens.length, 1);
});

test('recusar exige motivo; aprovar da o selo e apaga o documento', async () => {
  const id = (await adm('GET', '/admin/verificacoes')).dados.itens[0].id;
  assert.equal((await adm('POST', `/admin/verificacoes/${id}/decidir`, { decisao: 'recusar' })).status, 400);
  assert.equal((await adm('POST', `/admin/verificacoes/${id}/decidir`, { decisao: 'aprovar' })).status, 200);
  const sobra = (await consulta('SELECT documento FROM documentos_identidade WHERE id = $1', [id])).rows[0];
  assert.equal(sobra.documento, null);
  assert.equal((await adm('POST', `/admin/verificacoes/${id}/decidir`, { decisao: 'aprovar' })).status, 404);
  const det = await app.api('GET', `/anuncios/${anuncio}`, null, carlos.token);
  assert.equal(det.dados.fornecedor.verificado, true);
  assert.equal((await app.api('GET', '/me/verificacao', null, zeca.token)).dados.verificado, true);
  assert.equal((await app.api('POST', '/me/verificacao', { tipo: 'cnh', foto: png }, zeca.token)).status, 409);
});

test('recusa mostra o motivo e permite reenviar', async () => {
  await app.api('POST', '/me/verificacao', { tipo: 'rg', foto: png }, carlos.token);
  const id = (await adm('GET', '/admin/verificacoes')).dados.itens[0].id;
  await adm('POST', `/admin/verificacoes/${id}/decidir`, { decisao: 'recusar', motivo: 'Foto cortada' });
  const v = (await app.api('GET', '/me/verificacao', null, carlos.token)).dados;
  assert.equal(v.verificado, false);
  assert.equal(v.ultima.motivo, 'Foto cortada');
  assert.equal((await app.api('POST', '/me/verificacao', { tipo: 'rg', foto: png }, carlos.token)).status, 201);
});
