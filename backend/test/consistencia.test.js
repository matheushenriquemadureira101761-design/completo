// Furos de lógica achados na auditoria: reserva em dobro, cancelamento que não desfazia o fechamento,
// carga vencida aceita, rota em dia ocupado e Pró bloqueado por fim de teste.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let mot; let ana; let bia; let veiculo; let idAnuncio;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const trecho = { origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' };

async function assinar(zap) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento)
    SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [zap]);
}
async function pedido(cliente, dia) {
  const p = await post(cliente.token, `/anuncios/${idAnuncio}/orcamentos`, { carga: 'graos', dataDesejada: dia });
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  assert.equal((await post(mot.token, `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 500000 })).status, 201);
  return p.dados.id;
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, pedidos_carga, interesses_carga, conversas, operacoes, anuncios, orcamentos RESTART IDENTITY CASCADE');
  mot = await app.entrar('(66) 99999-1101', 'fornecedor', 'Motorista Auditoria');
  ana = await app.entrar('(66) 99999-1102', 'contratante', 'Ana Auditoria');
  bia = await app.entrar('(66) 99999-1103', 'contratante', 'Bia Auditoria');
  await assinar('5566999991101');
  veiculo = (await post(mot.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Auditoria', capacidadeKg: 30000 })).dados.id;
  idAnuncio = (await post(mot.token, '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de grãos auditoria', precoCentavos: 900, unidade: 'km', veiculoId: veiculo })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('reserva em dobro: dois pedidos para o mesmo dia, só o primeiro aceite vale', async () => {
  const dia = somarDias(hoje, 4);
  const pa = await pedido(ana, dia);
  const pb = await pedido(bia, dia); // os dois pedidos entram: na hora do pedido o veículo ainda estava livre
  assert.equal((await post(ana.token, `/orcamentos/${pa}/aceitar`)).status, 200);
  const segundo = await post(bia.token, `/orcamentos/${pb}/aceitar`);
  assert.equal(segundo.status, 409);
  assert.equal(segundo.dados.codigo, 'veiculo_ocupado');
  // o fornecedor fechando pelo caminho antigo também não fura a agenda
  const antigo = await app.api('PATCH', `/orcamentos/${pb}`, { status: 'fechado' }, mot.token);
  assert.equal(antigo.status, 409);
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM operacoes')).rows[0].n, 1);
  globalThis.__pa = pa; globalThis.__pb = pb; globalThis.__dia = dia;
});

test('cancelar o negócio desfaz o fechamento: pedido cancelado, data livre, e o outro cliente consegue fechar', async () => {
  const op = (await app.api('GET', '/operacoes', null, ana.token)).dados.itens[0].id;
  assert.equal((await post(ana.token, `/operacoes/${op}/cancelar`)).status, 200);
  const enviados = (await app.api('GET', '/orcamentos?papel=enviados', null, ana.token)).dados;
  assert.equal(enviados.find((o) => o.id === globalThis.__pa).status, 'cancelado', 'não fica como "Fechado"');
  const agenda = (await app.api('GET', '/veiculos', null, mot.token)).dados.itens[0].indisponiveis;
  assert.equal(agenda.includes(globalThis.__dia), false);
  assert.equal((await post(bia.token, `/orcamentos/${globalThis.__pb}/aceitar`)).status, 200, 'agora a data está livre para a Bia');
});

test('carga aceita e depois cancelada volta a ficar aberta; carga vencida não pode ser aceita', async () => {
  const dia = somarDias(hoje, 12);
  const carga = (await post(ana.token, '/cargas', { carga: 'graos', ...trecho, dataDesejada: dia })).dados.id;
  await post(mot.token, `/cargas/${carga}/interesse`, { veiculoId: veiculo, valorCentavos: 700000 });
  const oferta = (await app.api('GET', `/cargas/${carga}/interesses`, null, ana.token)).dados.itens[0].id;
  const ok = await post(ana.token, `/interesses/${oferta}/aceitar`);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal((await post(ana.token, `/operacoes/${ok.dados.operacaoId}/cancelar`)).status, 200);
  const minhas = (await app.api('GET', '/cargas/minhas', null, ana.token)).dados.itens.find((c) => c.id === carga);
  assert.equal(minhas.situacao, 'aberta', 'a carga volta a receber ofertas');
  assert.equal((await app.api('GET', `/cargas/${carga}/interesses`, null, ana.token)).dados.itens[0].status, 'cancelada');

  // carga com data vencida e oferta pendente: não dá para aceitar
  const velha = (await post(bia.token, '/cargas', { carga: 'graos', ...trecho, dataDesejada: somarDias(hoje, 15) })).dados.id;
  await post(mot.token, `/cargas/${velha}/interesse`, { veiculoId: veiculo, valorCentavos: 800000 });
  await consulta(`UPDATE pedidos_carga SET data_desejada = CURRENT_DATE - 3, expira_em = CURRENT_DATE - 3 WHERE id = $1`, [velha]);
  const o2 = (await app.api('GET', `/cargas/${velha}/interesses`, null, bia.token)).dados.itens[0].id;
  const r = await post(bia.token, `/interesses/${o2}/aceitar`);
  assert.equal(r.status, 409);
  assert.equal(r.dados.codigo, 'carga_expirada');
});

test('rota em dia que o veículo já está ocupado é barrada na publicação', async () => {
  const dia = somarDias(hoje, 20);
  await app.api('PATCH', `/veiculos/${veiculo}/disponibilidade`, { indisponiveis: [dia] }, mot.token);
  const r = await post(mot.token, '/estrada', { veiculoId: veiculo, ...trecho, saida: dia });
  assert.equal(r.status, 409);
  assert.equal(r.dados.codigo, 'veiculo_ocupado');
  assert.equal((await post(mot.token, '/estrada', { veiculoId: veiculo, ...trecho, saida: somarDias(dia, 1) })).status, 201);
});

test('Pró liberado pela equipe sobe de plano mesmo com o teste encerrado e sem assinatura paga', async () => {
  const cris = await app.entrar('(66) 99999-1104', 'fornecedor', 'Cris Pró');
  await consulta(`UPDATE usuarios SET teste_fim = CURRENT_DATE - 20 WHERE id = $1`, [cris.id]);
  const antes = (await app.api('GET', '/me', null, cris.token)).dados;
  assert.equal(antes.plano, 'gratuito');
  assert.equal(antes.situacao.acesso, false, 'sem teste e sem assinatura: sem as vantagens do Básico');
  assert.equal((await post(cris.token, '/veiculos', { tipo: 'bau', marcaModelo: 'VW Delivery', capacidadeKg: 6000 })).status, 201, 'mas o Gratuito continua usando o app');
  await app.api('POST', `/admin/usuarios/${cris.id}/pro`, { ate: somarDias(hoje, 30) }, null, EQUIPE);
  const me = (await app.api('GET', '/me', null, cris.token)).dados;
  assert.equal(me.plano, 'pro');
  assert.equal(me.situacao.acesso, true);
  assert.equal((await post(cris.token, '/veiculos', { tipo: 'bau', marcaModelo: 'VW Delivery', capacidadeKg: 6000 })).status, 201);
});

test('rota sem veículo: só diz o que leva, e o segmento é conferido', async () => {
  const dia = somarDias(hoje, 25);
  const ok = await post(mot.token, '/estrada', { segmentos: 'cargas_gerais', ...trecho, saida: dia });
  assert.equal(ok.status, 201);
  assert.equal(ok.dados.veiculoId, null);
  assert.equal(ok.dados.segmentos, 'cargas_gerais');
  assert.equal((await post(mot.token, '/estrada', { segmentos: 'qualquer', ...trecho, saida: dia })).status, 400);
});

test('veículo novo já vira um anúncio de frete, com o segmento e a região do veículo', async () => {
  process.env.ANUNCIO_AUTOMATICO_VEICULO = 'sim';
  try {
    const dono = await app.entrar('(66) 99999-1190', 'fornecedor', 'Dono Moto');
    const r = await post(dono.token, '/veiculos', { tipo: 'carretinha', marcaModelo: 'Moto com carretinha', capacidadeKg: 300 });
    assert.equal(r.status, 201);
    assert.ok(r.dados.anuncioId, 'criou o anúncio');
    const a = (await app.api('GET', `/anuncios/${r.dados.anuncioId}`, null, dono.token)).dados;
    assert.equal(a.categoria, 'fretes');
    assert.equal(a.veiculoId, r.dados.id);
    assert.equal(a.segmento, 'cargas_gerais');
  } finally { process.env.ANUNCIO_AUTOMATICO_VEICULO = 'nao'; }
});
