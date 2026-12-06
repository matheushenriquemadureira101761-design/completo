// "Preciso de...": pedido aberto de máquina/serviço, aviso a quem oferece, resposta com valor e aceite que vira negócio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let carlos; let zeca; let pedro; let longe; let intruso; let idColheitadeira; let idTrator; let demanda; let proposta;
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const caixa = async (t) => (await app.api('GET', '/notificacoes', null, t)).dados.itens;
async function esperar(t, filtro, ms = 3000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { const a = (await caixa(t)).find(filtro); if (a) return a; await new Promise((r) => setTimeout(r, 50)); }
  return null;
}
async function assinar(zap) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [zap]);
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE demandas, propostas_demanda, anuncios, veiculos, orcamentos, operacoes, conversas, notificacoes RESTART IDENTITY CASCADE');
  carlos = await app.entrar('(66) 99999-1601', 'contratante', 'Carlos Produtor');
  zeca = await app.entrar('(66) 99999-1602', 'fornecedor', 'Zeca Colheitas');
  pedro = await app.entrar('(66) 99999-1603', 'fornecedor', 'Pedro Pulverizador');
  longe = await app.entrar('(66) 99999-1604', 'fornecedor', 'Lia Longe');
  intruso = await app.entrar('(66) 99999-1605', 'contratante', 'Intruso');
  await assinar('5566999991602');
  idColheitadeira = (await post(zeca.token, '/anuncios', { ...ANUNCIO, titulo: 'Colheitadeira John Deere com operador', cidade: 'Água Boa', uf: 'MT', raioKm: 150 })).dados.id;
  idTrator = (await post(pedro.token, '/anuncios', { ...ANUNCIO, titulo: 'Trator 110 cv para aluguel', cidade: 'Água Boa', uf: 'MT', raioKm: 150 })).dados.id;
  await post(longe.token, '/anuncios', { ...ANUNCIO, titulo: 'Colheitadeira no Rio Grande do Sul', cidade: 'Passo Fundo', uf: 'RS', raioKm: 100 });
});
after(async () => { app.servidor.close(); await pool.end(); });

test('publicar o pedido: valida tudo e conta no limite de pedidos do Gratuito', async () => {
  const base = { categoria: 'maquinas', titulo: 'Colheitadeira para 200 hectares de soja', quantidade: 200, unidade: 'hectare', dataDesejada: somarDias(hoje, 10), cidade: 'Água Boa', uf: 'MT' };
  assert.equal((await post(carlos.token, '/demandas', { ...base, categoria: 'fretes' })).dados.codigo, 'categoria');
  assert.equal((await post(carlos.token, '/demandas', { ...base, titulo: 'Oi' })).dados.codigo, 'titulo');
  assert.equal((await post(carlos.token, '/demandas', { ...base, quantidade: -3 })).dados.codigo, 'quantidade');
  assert.equal((await post(carlos.token, '/demandas', { ...base, unidade: 'metro' })).dados.codigo, 'unidade');
  assert.equal((await post(carlos.token, '/demandas', { ...base, dataDesejada: somarDias(hoje, -1) })).dados.codigo, 'data');
  assert.equal((await post(carlos.token, '/demandas', { ...base, cidade: 'Lugar Nenhum' })).dados.codigo, 'cidade');
  assert.equal((await post(carlos.token, '/demandas', { ...base, titulo: 'Colheitadeira, seu otário' })).dados.codigo, 'palavra_proibida');
  const ok = await post(carlos.token, '/demandas', base);
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal(ok.dados.quantidadeTexto, '200 hectares');
  demanda = ok.dados.id;
  assert.equal((await app.api('GET', '/me', null, carlos.token)).dados.uso.pedidosAtivos, 1);
});

test('quem oferece a mesma coisa por perto é avisado; quem oferece outra coisa ou mora longe, não', async () => {
  const aviso = await esperar(zeca.token, (n) => n.tipo === 'demanda');
  assert.ok(aviso, 'Zeca (colheitadeira, mesma cidade) recebeu');
  assert.match(aviso.titulo, /Alguém precisa do que você oferece/);
  assert.equal(aviso.dados.demandaId, demanda);
  await new Promise((r) => setTimeout(r, 300));
  assert.equal((await caixa(pedro.token)).length, 0, 'trator não é colheitadeira');
  assert.equal((await caixa(longe.token)).length, 0, 'colheitadeira do Rio Grande do Sul não atende Água Boa');
  assert.equal((await caixa(carlos.token)).length, 0, 'o dono do pedido não é avisado');
});

test('oportunidades: aparecem para quem tem anúncio compatível, com o anúncio que serve', async () => {
  const o = (await app.api('GET', '/demandas', null, zeca.token)).dados;
  assert.equal(o.itens.length, 1);
  assert.equal(o.itens[0].titulo, 'Colheitadeira para 200 hectares de soja');
  assert.equal(o.itens[0].contratante, 'Carlos');
  assert.equal(o.itens[0].meusAnuncios[0].id, idColheitadeira);
  assert.equal((await app.api('GET', '/demandas', null, pedro.token)).dados.itens.length, 0);
  assert.equal((await app.api('GET', '/demandas', null, intruso.token)).dados.semAnuncios, true, 'quem não anuncia não vê oportunidades');
  assert.equal((await app.api('GET', '/demandas')).status, 401);
});

test('resposta com valor: só com anúncio seu, da categoria certa; o dono vê quem respondeu', async () => {
  assert.equal((await post(carlos.token, `/demandas/${demanda}/proposta`, { anuncioId: idColheitadeira, valorCentavos: 1 })).dados.codigo, 'propria_demanda');
  assert.equal((await post(zeca.token, `/demandas/${demanda}/proposta`, { anuncioId: idColheitadeira, valorCentavos: 0 })).dados.codigo, 'valor');
  assert.equal((await post(zeca.token, `/demandas/${demanda}/proposta`, { anuncioId: idTrator, valorCentavos: 900000 })).dados.codigo, 'anuncio', 'anúncio de outra pessoa');
  const ok = await post(zeca.token, `/demandas/${demanda}/proposta`, { anuncioId: idColheitadeira, valorCentavos: 1500000, mensagem: 'Levo o operador junto.' });
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal((await post(zeca.token, `/demandas/${demanda}/proposta`, { anuncioId: idColheitadeira, valorCentavos: 1400000 })).dados.atualizada, true, 'mudar o valor atualiza a mesma resposta');
  assert.ok(await esperar(carlos.token, (n) => n.tipo === 'demanda_resposta'), 'o dono foi avisado');
  const lista = (await app.api('GET', `/demandas/${demanda}/propostas`, null, carlos.token)).dados.itens;
  assert.equal(lista.length, 1);
  assert.equal(lista[0].valorCentavos, 1400000);
  assert.equal(lista[0].fornecedor.nome, 'Zeca Colheitas');
  proposta = lista[0].id;
  assert.equal((await app.api('GET', `/demandas/${demanda}/propostas`, null, intruso.token)).status, 404, 'só o dono vê as respostas');
  assert.equal((await app.api('GET', '/demandas/respostas', null, zeca.token)).dados.itens[0].status, 'enviada');
});

test('aceitar fecha o pedido, cria o negócio e a conversa; não aceita duas vezes nem de outra pessoa', async () => {
  assert.equal((await post(zeca.token, `/propostas-demanda/${proposta}/aceitar`)).status, 404, 'quem respondeu não aceita a própria resposta');
  assert.equal((await post(intruso.token, `/propostas-demanda/${proposta}/aceitar`)).status, 404);
  const ok = await post(carlos.token, `/propostas-demanda/${proposta}/aceitar`);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.ok(ok.dados.operacaoId && ok.dados.conversaId);
  assert.equal((await post(carlos.token, `/propostas-demanda/${proposta}/aceitar`)).dados.codigo, 'demanda_encerrada');
  assert.equal((await app.api('GET', '/demandas/minhas', null, carlos.token)).dados.itens[0].situacao, 'atendida');
  assert.equal((await app.api('GET', '/demandas', null, zeca.token)).dados.itens.length, 0, 'sai das oportunidades');
  for (const t of [carlos.token, zeca.token]) {
    const op = (await app.api('GET', '/operacoes', null, t)).dados.itens.find((o) => o.id === ok.dados.operacaoId);
    assert.ok(op); assert.equal(op.estado, 'contratado'); assert.equal(op.valorCentavos, 1400000);
  }
  assert.ok(await esperar(zeca.token, (n) => n.tipo === 'chat'), 'o fornecedor foi avisado');
  assert.equal((await post(zeca.token, `/demandas/${demanda}/proposta`, { anuncioId: idColheitadeira, valorCentavos: 100 })).status, 404, 'pedido atendido não recebe mais respostas');
});

test('cancelar libera a vaga e recusa as respostas; pedido vencido não pode ser aceito', async () => {
  const d = (await post(carlos.token, '/demandas', { categoria: 'servicos', titulo: 'Pulverização de 80 hectares', quantidade: 80, unidade: 'hectare', dataDesejada: somarDias(hoje, 6) })).dados.id;
  const outraMaq = (await post(zeca.token, '/anuncios', { ...ANUNCIO, categoria: 'servicos', titulo: 'Pulverização com drone', precoCentavos: null, unidade: null, cidade: 'Água Boa', uf: 'MT' })).dados.id;
  await assinar('5566999991601'); // Carlos no Básico para o resto do teste
  await post(zeca.token, `/demandas/${d}/proposta`, { anuncioId: outraMaq, valorCentavos: 800000 });
  assert.equal((await post(intruso.token, `/demandas/${d}/cancelar`)).status, 404);
  assert.equal((await post(carlos.token, `/demandas/${d}/cancelar`)).status, 200);
  assert.equal((await consulta('SELECT status FROM propostas_demanda WHERE demanda_id = $1', [d])).rows[0].status, 'recusada');
  assert.equal((await post(carlos.token, `/demandas/${d}/cancelar`)).dados.codigo, 'demanda_encerrada');

  const v = (await post(carlos.token, '/demandas', { categoria: 'servicos', titulo: 'Pulverização atrasada', dataDesejada: somarDias(hoje, 3) })).dados.id;
  await post(zeca.token, `/demandas/${v}/proposta`, { anuncioId: outraMaq, valorCentavos: 500000 });
  await consulta(`UPDATE demandas SET data_desejada = CURRENT_DATE - 2, expira_em = CURRENT_DATE - 2 WHERE id = $1`, [v]);
  const p = (await app.api('GET', `/demandas/${v}/propostas`, null, carlos.token)).dados.itens[0].id;
  assert.equal((await post(carlos.token, `/propostas-demanda/${p}/aceitar`)).dados.codigo, 'demanda_expirada');
});

test('Gratuito: o pedido conta no limite de 3 pedidos ativos', async () => {
  const novo = await app.entrar('(66) 99999-1606', 'contratante', 'Gratuita Limite');
  const base = { categoria: 'maquinas', titulo: 'Preciso de uma plantadeira', dataDesejada: somarDias(hoje, 8) };
  for (let i = 0; i < 3; i++) assert.equal((await post(novo.token, '/demandas', { ...base, titulo: `Preciso de uma plantadeira ${i}` })).status, 201);
  const r = await post(novo.token, '/demandas', base);
  assert.equal(r.status, 403);
  assert.equal(r.dados.codigo, 'limite_plano');
});
