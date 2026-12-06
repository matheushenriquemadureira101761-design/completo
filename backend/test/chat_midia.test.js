// Chat: foto, voz, chave de envio (sem duplicar no reenvio) e privacidade da midia.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let ana; let beto; let intruso; let conversa;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 9)]).toString('base64');
const audio = Buffer.alloc(2000, 3).toString('base64');
const midia = (t, b) => app.api('POST', `/conversas/${conversa}/midia`, b, t);
const msgs = async (t) => (await app.api('GET', `/conversas/${conversa}/mensagens`, null, t)).dados.itens;

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE chat_mensagens, conversas, anuncios RESTART IDENTITY CASCADE');
  ana = await app.entrar('(66) 99999-1801', 'contratante', 'Ana Cliente');
  beto = await app.entrar('(66) 99999-1802', 'fornecedor', 'Beto Prestador');
  intruso = await app.entrar('(66) 99999-1803', 'contratante', 'Intruso');
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = '(66) 99999-1802' ON CONFLICT DO NOTHING`);
  const an = (await app.api('POST', '/anuncios', ANUNCIO, beto.token)).dados.id;
  conversa = (await app.api('POST', '/conversas', { anuncioId: an }, ana.token)).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('foto: grava, aparece como foto e so os dois leem o arquivo', async () => {
  const r = await midia(ana.token, { tipo: 'foto', dados: png });
  assert.equal(r.status, 201);
  const l = (await msgs(beto.token)).find((m) => m.tipo === 'foto');
  assert.ok(l);
  assert.equal(JSON.stringify(l).includes(png.slice(0, 40)), false); // a lista nunca carrega o arquivo
  const arq = await app.api('GET', `/conversas/${conversa}/mensagens/${l.id}/midia`, null, beto.token);
  assert.equal(arq.status, 200);
  assert.equal(arq.dados.mime, 'image/png');
  assert.equal((await app.api('GET', `/conversas/${conversa}/mensagens/${l.id}/midia`, null, intruso.token)).status, 404);
  const bin = await fetch(`${app.base}/conversas/${conversa}/mensagens/${l.id}/arquivo`, { headers: { Authorization: `Bearer ${beto.token}` } });
  assert.equal(bin.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await bin.arrayBuffer()).toString('base64'), png);
  const negado = await fetch(`${app.base}/conversas/${conversa}/mensagens/${l.id}/arquivo`, { headers: { Authorization: `Bearer ${intruso.token}` } });
  assert.equal(negado.status, 404);
  assert.equal((await fetch(`${app.base}/conversas/${conversa}/mensagens/${l.id}/arquivo`)).status, 401);
});

test('foto invalida e audio fora das regras sao barrados', async () => {
  assert.equal((await midia(ana.token, { tipo: 'foto', dados: 'lixo' })).status, 400);
  assert.equal((await midia(ana.token, { tipo: 'voz', dados: audio, mime: 'video/mp4', duracaoSeg: 5 })).dados.codigo, 'audio_formato');
  assert.equal((await midia(ana.token, { tipo: 'voz', dados: audio, mime: 'audio/mp4', duracaoSeg: 999 })).dados.codigo, 'audio_longo');
  assert.equal((await midia(ana.token, { tipo: 'voz', dados: 'AAAA', mime: 'audio/mp4', duracaoSeg: 5 })).dados.codigo, 'audio_invalido');
  assert.equal((await midia(ana.token, { tipo: 'arquivo', dados: png })).status, 400);
});

test('voz: envia com duracao e a outra pessoa ve; quem nao participa nao envia', async () => {
  assert.equal((await midia(beto.token, { tipo: 'voz', dados: audio, mime: 'audio/mp4', duracaoSeg: 12 })).status, 201);
  const v = (await msgs(ana.token)).find((m) => m.tipo === 'voz');
  assert.equal(v.duracaoSeg, 12);
  assert.equal(v.minha, false);
  assert.equal((await midia(intruso.token, { tipo: 'foto', dados: png })).status, 404);
});

test('chave de envio: reenviar a mesma mensagem nao duplica (texto e foto)', async () => {
  const chave = 'chave-teste-0001';
  const a = await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'Bom dia, tudo bem?', chaveEnvio: chave }, ana.token);
  const b = await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'Bom dia, tudo bem?', chaveEnvio: chave }, ana.token);
  assert.equal(a.dados.id, b.dados.id);
  assert.equal((await msgs(ana.token)).filter((m) => m.corpo === 'Bom dia, tudo bem?').length, 1);
  const c = await midia(ana.token, { tipo: 'foto', dados: png, chaveEnvio: 'chave-foto-0002' });
  const d = await midia(ana.token, { tipo: 'foto', dados: png, chaveEnvio: 'chave-foto-0002' });
  assert.equal(c.dados.id, d.dados.id);
  assert.equal((await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'oi', chaveEnvio: 'curta' }, ana.token)).status, 400);
});

test('nao lidas contam foto e voz, e o texto continua filtrado para o Gratuito', async () => {
  const nl = (await app.api('GET', '/conversas/nao-lidas', null, beto.token)).dados;
  assert.ok((nl.total ?? nl.naoLidas) >= 1);
  const r = await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'me chama no 66 99999 1234' }, ana.token);
  assert.equal(r.status, 422);
});
