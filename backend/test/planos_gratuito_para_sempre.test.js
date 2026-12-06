// Decisões do dono (02/12/2026): Gratuito é para sempre; os 7 primeiros dias dão as vantagens do Básico;
// Básico R$ 44,90 e Pró R$ 119,90; "Preciso de…" conta nos 3 pedidos; foto e voz livres no chat do Gratuito.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
const { planoDaSituacao, MIDIA_NO_GRATUITO } = await import('../src/lib/planos.js');
let app; let nova; let velha; let dono;
const hoje = agoraLocal('America/Cuiaba').data;

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, orcamentos, operacoes, conversas, demandas RESTART IDENTITY CASCADE');
  dono = await app.entrar('(66) 99999-3101', 'fornecedor', 'Dono do Anúncio');
  nova = await app.entrar('(66) 99999-3102', 'fornecedor', 'Pessoa Nova', { emTeste: true });
  velha = await app.entrar('(66) 99999-3103', 'contratante', 'Pessoa Antiga'); // já passou dos 7 dias
});
after(async () => { app.servidor.close(); await pool.end(); });

test('os preços vêm do servidor: Básico R$ 44,90 e Pró R$ 119,90', async () => {
  const me = (await app.api('GET', '/me', null, nova.token)).dados;
  assert.deepEqual(me.precos, { basico: '44,90', pro: '119,90' });
  assert.equal(me.situacao.valor, '44,90');
});

test('nos 7 primeiros dias a pessoa usa as vantagens do Básico: sem limite de ofertas e com o WhatsApp', async () => {
  const me = (await app.api('GET', '/me', null, nova.token)).dados;
  assert.equal(me.situacao.estado, 'teste');
  assert.equal(me.plano, 'basico');
  assert.equal(me.calculadoraFrete, true);
  const ids = [];
  for (let i = 1; i <= 4; i++) {
    const r = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: `Trator número ${i} com operador` }, nova.token);
    assert.equal(r.status, 201, `oferta ${i}: ${JSON.stringify(r.dados)}`);
    ids.push(r.dados.id);
  }
  const doDono = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Trator do dono com operador' }, dono.token);
  assert.equal(doDono.status, 201);
  const contato = await app.api('POST', `/anuncios/${doDono.dados.id}/contato`, null, nova.token);
  assert.equal(contato.status, 200, 'durante o teste o WhatsApp está liberado');
  assert.match(contato.dados.link, /^https:\/\/wa\.me\//);
});

test('no 8º dia a pessoa continua no app, no plano Gratuito: o que ela já tem fica guardado e as vantagens do Básico saem', async () => {
  await consulta('UPDATE usuarios SET teste_fim = CURRENT_DATE - 3 WHERE id = $1', [nova.id]);
  const me = (await app.api('GET', '/me', null, nova.token)).dados;
  assert.equal(me.situacao.estado, 'teste_terminou');
  assert.equal(me.plano, 'gratuito');
  assert.equal(me.calculadoraFrete, false);
  assert.equal((await app.api('GET', '/anuncios', null, nova.token)).status, 200, 'continua vendo os anúncios');
  const meus = (await app.api('GET', '/anuncios/meus', null, nova.token)).dados;
  assert.equal(meus.filter((a) => a.status === 'ativo').length, 4, 'as 4 ofertas continuam no ar (nada é apagado)');
  const quinta = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Quinto trator com operador' }, nova.token);
  assert.equal(quinta.status, 403, 'mas não dá para publicar outra acima do limite do Gratuito');
  assert.equal(quinta.dados.codigo, 'limite_plano');
  const anuncioDoDono = (await app.api('GET', '/anuncios/meus', null, dono.token)).dados[0].id;
  const contato = await app.api('POST', `/anuncios/${anuncioDoDono}/contato`, null, nova.token);
  assert.equal(contato.status, 403);
  assert.equal(contato.dados.codigo, 'plano_whatsapp', 'WhatsApp só no Básico');
});

test('quem já passou do teste conversa, pede orçamento e usa o app normalmente (nada diz "acesso pausado")', async () => {
  const anuncioDoDono = (await app.api('GET', '/anuncios/meus', null, dono.token)).dados[0].id;
  const orc = await app.api('POST', `/anuncios/${anuncioDoDono}/orcamentos`, { mensagem: 'Preciso para a semana que vem.', dataDesejada: somarDias(hoje, 7) }, velha.token);
  assert.ok([200, 201].includes(orc.status), `orçamento: ${orc.status} ${JSON.stringify(orc.dados)}`);
  const conversas = await app.api('GET', '/conversas', null, velha.token);
  assert.equal(conversas.status, 200);
  assert.equal((await app.api('GET', '/veiculos', null, velha.token)).status, 200);
});

test('o fim da assinatura paga também só devolve ao Gratuito (a pessoa não é barrada)', async () => {
  const antes = planoDaSituacao({ estado: 'atrasada' });
  assert.equal(antes, 'basico', 'na tolerância de 3 dias ainda é Básico');
  assert.equal(planoDaSituacao({ estado: 'pausada' }), 'gratuito');
  assert.equal(planoDaSituacao({ estado: 'teste_terminou' }), 'gratuito');
  assert.equal(planoDaSituacao({ estado: 'teste' }), 'basico');
});

test('foto e voz no chat continuam liberadas para o Gratuito (decisão do dono)', () => {
  assert.equal(MIDIA_NO_GRATUITO, true);
});

test('"Preciso de…" conta nos 3 pedidos ativos do Gratuito', async () => {
  const pedido = (titulo) => app.api('POST', '/demandas', { categoria: 'maquinas', titulo, quantidade: 200, unidade: 'hectare', dataDesejada: somarDias(hoje, 10), cidade: 'Água Boa', uf: 'MT' }, velha.token);
  for (let i = 1; i <= 3; i++) {
    const r = await pedido(`Colheitadeira para soja, pedido ${i}`);
    assert.equal(r.status, 201, `pedido ${i}: ${JSON.stringify(r.dados)}`);
  }
  const quarto = await pedido('Colheitadeira para soja, pedido 4');
  assert.equal(quarto.status, 403);
  assert.equal(quarto.dados.codigo, 'limite_plano');
  const me = (await app.api('GET', '/me', null, velha.token)).dados;
  assert.equal(me.uso.pedidosAtivos, 3);
});

test('Pró pela loja: a compra do produto Pró libera o plano Pró e não mexe na assinatura do Básico', async () => {
  const r = await app.api('POST', '/assinatura/loja', { plataforma: 'android', tokenCompra: 'teste_pro_1' }, velha.token);
  assert.equal(r.status, 200, JSON.stringify(r.dados));
  assert.equal(r.dados.plano, 'pro');
  const me = (await app.api('GET', '/me', null, velha.token)).dados;
  assert.equal(me.plano, 'pro');
  const compra = (await consulta("SELECT produto FROM compras_loja WHERE usuario_id = $1", [velha.id])).rows[0];
  assert.equal(compra.produto, 'agrovinc_pro_mensal');
  const assin = (await consulta('SELECT 1 FROM assinaturas WHERE usuario_id = $1', [velha.id])).rowCount;
  assert.equal(assin, 0, 'não criou assinatura do Básico');
});
