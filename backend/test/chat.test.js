// Chat interno com o banco de verdade: conversa só dos participantes, não lidas, filtro de contato por plano, avisos do pedido.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let carla; let beto; let duda; let intruso; let idAnuncio; let conversaBeto;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };

async function assinar(whatsappDigitos) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento)
    SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [whatsappDigitos]);
}
const enviar = (token, conversa, corpo) => app.api('POST', `/conversas/${conversa}/mensagens`, { corpo }, token);
const ler = (token, conversa, depois = 0) => app.api('GET', `/conversas/${conversa}/mensagens?depois=${depois}`, null, token);

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, veiculos, orcamentos, operacoes, conversas, chat_mensagens, chat_bloqueadas RESTART IDENTITY CASCADE');
  carla = await app.entrar('(66) 99999-5001', 'fornecedor', 'Carla Transportes');
  beto = await app.entrar('(66) 99999-5002', 'contratante', 'Beto Gratuito');
  duda = await app.entrar('(66) 99999-5003', 'contratante', 'Duda Básico');
  intruso = await app.entrar('(66) 99999-5004', 'contratante', 'Intruso');
  await assinar('5566999995001'); // Carla: Básico
  await assinar('5566999995003'); // Duda: Básico
  const a = await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de móveis e mudanças', precoCentavos: 900, unidade: 'km', segmento: 'cargas_gerais' }, carla.token);
  assert.equal(a.status, 201, JSON.stringify(a.dados));
  idAnuncio = a.dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('abrir conversa pelo anúncio: reaproveita a mesma; o dono não conversa consigo mesmo', async () => {
  const r = await app.api('POST', '/conversas', { anuncioId: idAnuncio }, beto.token);
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  conversaBeto = r.dados.id;
  assert.equal((await app.api('POST', '/conversas', { anuncioId: idAnuncio }, beto.token)).dados.id, conversaBeto, 'mesma conversa');
  assert.equal((await app.api('POST', '/conversas', { anuncioId: idAnuncio }, carla.token)).status, 400);
  assert.equal((await app.api('POST', '/conversas', { anuncioId: 999999 }, beto.token)).status, 404);
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM conversas')).rows[0].n, 1);
});

test('só os dois participantes enxergam a conversa', async () => {
  assert.equal((await ler(intruso.token, conversaBeto)).status, 404);
  assert.equal((await enviar(intruso.token, conversaBeto, 'oi')).status, 404);
  assert.equal((await app.api('GET', '/conversas/abc/mensagens', null, beto.token)).status, 404);
  assert.equal((await app.api('GET', '/conversas', null, intruso.token)).dados.itens.length, 0);
  assert.equal((await app.api('GET', `/conversas/${conversaBeto}/mensagens`)).status, 401, 'sem login não lê');
});

test('mensagens ficam guardadas, chegam para o outro lado e contam como não lidas até abrir', async () => {
  const m1 = await enviar(beto.token, conversaBeto, 'Olá! Você faz mudança de Água Boa para Nova Xavantina?');
  assert.equal(m1.status, 201, JSON.stringify(m1.dados));
  await enviar(beto.token, conversaBeto, 'São uns 20 móveis, 2 camas e 1 geladeira.');
  assert.equal((await app.api('GET', '/conversas/nao-lidas', null, carla.token)).dados.naoLidas, 2);
  assert.equal((await app.api('GET', '/conversas/nao-lidas', null, beto.token)).dados.naoLidas, 0, 'quem enviou não tem não lida');

  const lista = (await app.api('GET', '/conversas', null, carla.token)).dados.itens[0];
  assert.equal(lista.naoLidas, 2);
  assert.equal(lista.outroNome, 'Beto Gratuito');
  assert.match(lista.previa, /geladeira/);

  const lido = (await ler(carla.token, conversaBeto)).dados;
  assert.equal(lido.conversa.outroNome, 'Beto Gratuito');
  assert.deepEqual(lido.itens.map((m) => m.minha), [false, false]);
  assert.equal((await app.api('GET', '/conversas/nao-lidas', null, carla.token)).dados.naoLidas, 0, 'abrir marca como lida');
  assert.equal((await ler(beto.token, conversaBeto)).dados.itens.every((m) => m.lida), true, 'quem enviou vê que foi lida');

  await enviar(carla.token, conversaBeto, 'Faço sim! Posso na quinta.');
  const novas = (await ler(beto.token, conversaBeto, lido.itens.at(-1).id)).dados.itens;
  assert.deepEqual(novas.map((m) => [m.minha, m.corpo]), [[false, 'Faço sim! Posso na quinta.']]);
});

test('texto vazio, longo demais e palavrão são barrados', async () => {
  assert.equal((await enviar(beto.token, conversaBeto, '   ')).dados.codigo, 'mensagem_vazia');
  assert.equal((await enviar(beto.token, conversaBeto, 'a'.repeat(1001))).dados.codigo, 'mensagem_longa');
  assert.equal((await enviar(beto.token, conversaBeto, 'Seu otário, responde logo')).dados.codigo, 'palavra_proibida');
});

test('plano Gratuito: telefone e contato fora do app são barrados no servidor e ficam para revisão', async () => {
  const antes = (await consulta('SELECT COUNT(*)::int AS n FROM chat_mensagens')).rows[0].n;
  const r = await enviar(beto.token, conversaBeto, 'Me chama no 66 99999-1234');
  assert.equal(r.status, 422);
  assert.equal(r.dados.codigo, 'mensagem_bloqueada');
  assert.equal(r.dados.motivo, 'telefone');
  assert.match(r.dados.erro, /Plano Básico/);
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM chat_mensagens')).rows[0].n, antes, 'não foi entregue');
  assert.equal((await enviar(beto.token, conversaBeto, 'seis seis nove nove nove nove nove um dois tres quatro')).status, 422, 'disfarce por extenso');
  assert.equal((await enviar(beto.token, conversaBeto, 'vamos no zap?')).dados.motivo, 'aplicativo');

  // valores e quantidades passam
  assert.equal((await enviar(beto.token, conversaBeto, 'Combinado: R$ 1.500,00 para 12 500 kg, saída dia 10/12 às 14:30')).status, 201);

  // quem recebe do lado Básico, mas fala com um Gratuito, também não pode mandar o número (o Gratuito não tem o benefício)
  assert.equal((await enviar(carla.token, conversaBeto, 'Meu número é 66 99999-4321')).status, 422);

  // a equipe revê as barradas e marca falso positivo
  assert.equal((await app.api('GET', '/admin/chat/bloqueadas')).status, 404, 'sem a chave da equipe a rota não existe');
  const pendentes = (await app.api('GET', '/admin/chat/bloqueadas', null, null, EQUIPE)).dados.itens;
  assert.ok(pendentes.length >= 4);
  assert.equal(pendentes[0].autor != null, true);
  const rev = await app.api('POST', `/admin/chat/bloqueadas/${pendentes[0].id}/revisar`, { situacao: 'falso_positivo' }, null, EQUIPE);
  assert.equal(rev.status, 200, JSON.stringify(rev.dados));
  assert.equal((await app.api('GET', '/admin/chat/bloqueadas?situacao=falso_positivo', null, null, EQUIPE)).dados.itens.length, 1);
  assert.equal((await app.api('POST', `/admin/chat/bloqueadas/${pendentes[0].id}/revisar`, { situacao: 'qualquer' }, null, EQUIPE)).status, 400);
});

test('os dois no Plano Básico: contato fora do app é livre (o WhatsApp já é deles)', async () => {
  const c = (await app.api('POST', '/conversas', { anuncioId: idAnuncio }, duda.token)).dados.id;
  assert.equal((await enviar(duda.token, c, 'Pode me chamar no 66 99999-1234')).status, 201);
});

test('pedido, proposta e negócio fechado aparecem na conversa como avisos do sistema', async () => {
  const p = await app.api('POST', `/anuncios/${idAnuncio}/orcamentos`, { carga: 'moveis' }, beto.token);
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  const conversas = (await app.api('GET', '/conversas', null, beto.token)).dados.itens;
  assert.equal(conversas.length, 1, 'o pedido reaproveita a conversa que já existia');
  assert.equal(conversas[0].id, conversaBeto);
  assert.equal((await consulta('SELECT orcamento_id FROM conversas WHERE id = $1', [conversaBeto])).rows[0].orcamento_id, String(p.dados.id), 'conversa ligada ao pedido');

  // a fornecedora abre a conversa a partir do pedido que recebeu
  assert.equal((await app.api('POST', '/conversas', { orcamentoId: p.dados.id }, carla.token)).dados.id, conversaBeto);
  assert.equal((await app.api('POST', '/conversas', { orcamentoId: p.dados.id }, intruso.token)).status, 404);

  await app.api('POST', `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 250000 }, carla.token);
  await app.api('POST', `/orcamentos/${p.dados.id}/aceitar`, null, beto.token);
  const avisos = (await ler(beto.token, conversaBeto)).dados.itens.filter((m) => m.sistema).map((m) => m.corpo);
  assert.equal(avisos.length, 3);
  assert.match(avisos[0], /fez um pedido de móveis/);
  assert.match(avisos[1], /proposta de R\$\s?2\.500,00/);
  assert.match(avisos[2], /Negócio fechado/);
  assert.equal((await ler(beto.token, conversaBeto)).dados.itens.filter((m) => m.sistema).every((m) => m.minha === false), true);
  assert.equal((await app.api('GET', '/conversas/nao-lidas', null, beto.token)).dados.naoLidas, 0, 'aviso do sistema não vira "não lida"');
});

test('bloquear alguém esconde a conversa e impede mensagens', async () => {
  assert.equal((await app.api('POST', `/usuarios/${carla.id}/bloqueio`, {}, beto.token)).status, 200);
  assert.equal((await enviar(beto.token, conversaBeto, 'oi de novo')).status, 403);
  assert.equal((await enviar(carla.token, conversaBeto, 'oi')).status, 403);
  assert.equal((await app.api('GET', '/conversas', null, beto.token)).dados.itens.length, 0);
  assert.equal((await app.api('POST', '/conversas', { anuncioId: idAnuncio }, beto.token)).status, 403);
});

test('trava contra enxurrada de mensagens', async () => {
  const c = (await app.api('POST', '/conversas', { anuncioId: idAnuncio }, intruso.token)).dados.id;
  let barrado = null;
  for (let i = 0; i < 25 && !barrado; i++) { const r = await enviar(intruso.token, c, `mensagem ${i}`); if (r.status === 429) barrado = r; }
  assert.ok(barrado, 'deveria barrar antes de 25 mensagens por minuto');
  assert.equal(barrado.dados.codigo, 'muitas_mensagens');
});

test('telefone em pedaços é barrado, e quem insiste muitas vezes fica com o chat pausado por algumas horas', async () => {
  const f = await app.entrar('(66) 99999-5011', 'fornecedor', 'Fabio Frete', { perfilReal: 'oferece' });
  const g = await app.entrar('(66) 99999-5012', 'contratante', 'Gabi Gratuita', { perfilReal: 'precisa' });
  const an = await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete geral', precoCentavos: 900, unidade: 'km', segmento: 'cargas_gerais' }, f.token);
  assert.equal(an.status, 201, JSON.stringify(an.dados));
  const conv = (await app.api('POST', '/conversas', { anuncioId: an.dados.id }, g.token)).dados.id;
  assert.equal((await enviar(g.token, conv, '66')).status, 201);
  assert.equal((await enviar(g.token, conv, '99999')).status, 201);
  const completa = await enviar(g.token, conv, '1234');
  assert.equal(completa.status, 422, 'a mensagem que completa o telefone é barrada');
  // várias tentativas seguidas, cada vez de um jeito
  for (const t of ['R$ 66,99 R$ 99,91 R$ 234', 'sessenta e seis 99999 1234', 'meu zap é esse mesmo']) assert.equal((await enviar(g.token, conv, t)).status, 422, t);
  const quinta = await enviar(g.token, conv, 'seis seis nove nove nove nove nove um dois tres quatro');
  assert.equal(quinta.status, 422);
  const pausada = await enviar(g.token, conv, 'oi, tudo bem?');
  assert.equal(pausada.status, 429, 'depois de 5 tentativas o chat pausa');
  assert.equal(pausada.dados.codigo, 'chat_pausado');
  // a outra pessoa continua podendo escrever
  assert.equal((await enviar(f.token, conv, 'Olá! Posso ajudar com o frete.')).status, 201);
});
