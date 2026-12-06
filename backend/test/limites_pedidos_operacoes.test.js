// Limites do plano Gratuito, pedido objetivo com checagem de veículo/data, proposta e operação — com o banco de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let ana; let beto; let carla; let duda;
let bau; let idBau; const hoje = agoraLocal('America/Cuiaba').data;

const frete = (extra) => ({ ...ANUNCIO, categoria: 'fretes', precoCentavos: 900, unidade: 'km', segmento: 'cargas_gerais', ...extra });
async function assinar(whatsappDigitos) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento)
    SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [whatsappDigitos]);
}
async function publicar(token, extra) {
  const r = await app.api('POST', '/anuncios', frete(extra), token);
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  return r.dados.id;
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, veiculos, orcamentos, operacoes, contatos, avaliacoes RESTART IDENTITY CASCADE');
  ana = await app.entrar('(66) 99999-4001', 'fornecedor', 'Ana Gratuita');
  beto = await app.entrar('(66) 99999-4002', 'contratante', 'Beto Pedidos');
  carla = await app.entrar('(66) 99999-4003', 'fornecedor', 'Carla Transportes');
  duda = await app.entrar('(66) 99999-4004', 'contratante', 'Duda Cliente');
  await assinar('5566999994003'); // Carla é Plano Básico
});
after(async () => { app.servidor.close(); await pool.end(); });

// ---------------- Parte 4: limites do Gratuito ----------------
test('Gratuito: até 3 ofertas ativas (somando categorias); pausar ou remover libera a vaga', async () => {
  const a1 = await publicar(ana.token, { titulo: 'Frete de móveis na região' });
  const a2 = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Trator para aluguel' }, ana.token);
  const a3 = await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'servicos', titulo: 'Serviço de pulverização', precoCentavos: null, unidade: null, segmento: 'agronegocio' }, ana.token);
  assert.equal(a2.status, 201); assert.equal(a3.status, 201);

  const barrado = await app.api('POST', '/anuncios', frete({ titulo: 'Quarta oferta bloqueada' }), ana.token);
  assert.equal(barrado.status, 403);
  assert.equal(barrado.dados.codigo, 'limite_plano');
  assert.deepEqual([barrado.dados.tipo, barrado.dados.limite, barrado.dados.emUso], ['ofertasAtivas', 3, 3]);
  assert.match(barrado.dados.erro, /3 ofertas ativas/);

  const me = (await app.api('GET', '/me', null, ana.token)).dados;
  assert.deepEqual(me.uso, { ofertasAtivas: 3, pedidosAtivos: 0 });

  // pausar libera
  assert.equal((await app.api('PATCH', `/anuncios/${a1}/status`, { status: 'pausado' }, ana.token)).status, 200);
  const quarta = await app.api('POST', '/anuncios', frete({ titulo: 'Quarta oferta agora cabe' }), ana.token);
  assert.equal(quarta.status, 201, JSON.stringify(quarta.dados));
  // reativar sem vaga é barrado
  const volta = await app.api('PATCH', `/anuncios/${a1}/status`, { status: 'ativo' }, ana.token);
  assert.equal(volta.status, 403);
  assert.equal(volta.dados.codigo, 'limite_plano');
  // remover libera, e o histórico continua no banco
  await app.api('PATCH', `/anuncios/${quarta.dados.id}/status`, { status: 'removido' }, ana.token);
  assert.equal((await app.api('PATCH', `/anuncios/${a1}/status`, { status: 'ativo' }, ana.token)).status, 200);
  assert.equal((await consulta(`SELECT status FROM anuncios WHERE id = $1`, [quarta.dados.id])).rows[0].status, 'removido', 'nada é apagado');
});

test('Plano Básico não tem limite aplicado (os números dele ainda não foram definidos)', async () => {
  for (let i = 1; i <= 5; i++) await publicar(carla.token, { titulo: `Oferta da Carla número ${i}` });
  const me = (await app.api('GET', '/me', null, carla.token)).dados;
  assert.equal(me.plano, 'basico');
  assert.deepEqual(me.limites, { ofertasAtivas: null, pedidosAtivos: null });
  assert.equal(me.uso.ofertasAtivas, 5);
});

test('Gratuito: até 3 pedidos de transporte ativos; concluir, recusar ou cancelar libera', async () => {
  const lista = (await app.api('GET', '/anuncios?raio=300&categoria=fretes', null, beto.token)).dados.itens.filter((i) => i.titulo.startsWith('Oferta da Carla'));
  assert.ok(lista.length >= 5);
  const pedido = (i, corpo = {}) => app.api('POST', `/anuncios/${lista[i].id}/orcamentos`, corpo, beto.token);
  const ids = [];
  for (let i = 0; i < 3; i++) { const r = await pedido(i); assert.equal(r.status, 201, JSON.stringify(r.dados)); ids.push(r.dados.id); }
  const barrado = await pedido(3);
  assert.equal(barrado.status, 403);
  assert.equal(barrado.dados.codigo, 'limite_plano');
  assert.deepEqual([barrado.dados.tipo, barrado.dados.limite, barrado.dados.emUso], ['pedidosAtivos', 3, 3]);

  // pedir orçamento de máquina (não é transporte) não gasta vaga: usa um anúncio de máquina da Ana
  const trator = (await app.api('GET', '/anuncios?raio=300&categoria=maquinas', null, beto.token)).dados.itens[0];
  assert.equal((await app.api('POST', `/anuncios/${trator.id}/orcamentos`, {}, beto.token)).status, 201);

  // cancelar libera
  assert.equal((await app.api('PATCH', `/orcamentos/${ids[0]}`, { status: 'cancelado' }, beto.token)).status, 200);
  const novo = await pedido(3);
  assert.equal(novo.status, 201, JSON.stringify(novo.dados));
  assert.equal((await app.api('POST', `/anuncios/${lista[4].id}/orcamentos`, {}, beto.token)).dados.codigo, 'limite_plano');
  // recusado pela Carla libera
  await app.api('PATCH', `/orcamentos/${ids[1]}`, { status: 'recusado' }, carla.token);
  assert.equal((await app.api('POST', `/anuncios/${lista[4].id}/orcamentos`, {}, beto.token)).status, 201);
  assert.equal((await consulta(`SELECT COUNT(*)::int AS n FROM orcamentos WHERE contratante_id = $1`, [beto.id])).rows[0].n, 6, 'o histórico de pedidos não é apagado');
});

// ---------------- Parte 5: solicitação objetiva, disponibilidade, proposta, operação ----------------
test('pedido objetivo: o veículo precisa aceitar a carga; sem carga, pede só isso', async () => {
  const v = await app.api('POST', '/veiculos', { tipo: 'bau', marcaModelo: 'VW Delivery 11.180', capacidadeKg: 6000 }, carla.token);
  assert.equal(v.status, 201, JSON.stringify(v.dados));
  bau = v.dados.id;
  idBau = await publicar(carla.token, { titulo: 'Mudanças e entregas com o baú', veiculoId: bau });
  // outro anúncio compatível, para servir de alternativa
  await publicar(carla.token, { titulo: 'Outro baú para entregas locais', veiculoId: (await app.api('POST', '/veiculos', { tipo: 'bau', marcaModelo: 'Iveco Daily', capacidadeKg: 3500 }, carla.token)).dados.id });

  const semCarga = await app.api('POST', `/anuncios/${idBau}/orcamentos`, { dataDesejada: somarDias(hoje, 2) }, duda.token);
  assert.equal(semCarga.status, 400);
  assert.equal(semCarga.dados.codigo, 'carga');

  const grao = await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'graos', dataDesejada: somarDias(hoje, 2) }, duda.token);
  assert.equal(grao.status, 409);
  assert.equal(grao.dados.codigo, 'carga_incompativel');
  assert.match(grao.dados.erro, /não transporta grãos/i);
  assert.ok(Array.isArray(grao.dados.alternativas));

  assert.equal((await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'inventada' }, duda.token)).dados.codigo, 'carga');
  assert.equal((await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', origemCidade: 'Lugar Nenhum', origemUf: 'MT' }, duda.token)).dados.codigo, 'origem');
  assert.equal((await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: somarDias(hoje, 3), dataFim: somarDias(hoje, 2) }, duda.token)).dados.codigo, 'data_fim');
});

test('pedido objetivo vai completo para quem recebe', async () => {
  const r = await app.api('POST', `/anuncios/${idBau}/orcamentos`, {
    carga: 'eletrodomesticos', origemCidade: 'Nova Xavantina', origemUf: 'MT', destinoCidade: 'Água Boa', destinoUf: 'MT', dataDesejada: somarDias(hoje, 10),
  }, duda.token);
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  const rec = (await app.api('GET', '/orcamentos?papel=recebidos', null, carla.token)).dados.find((o) => o.id === r.dados.id);
  assert.equal(rec.origem, 'Nova Xavantina - MT');
  assert.equal(rec.destino, 'Água Boa - MT');
  assert.equal(rec.cargaNome, 'Geladeiras e eletrodomésticos');
  assert.equal(rec.podeFazerProposta, true);
  assert.equal(rec.mensagem, '', 'não exige texto livre');
  // fica para o teste de proposta
  globalThis.__pedidoDuda = r.dados.id;
});

test('agenda do veículo: dia ocupado barra o pedido e sugere a próxima data livre e alternativas', async () => {
  const ocupado = somarDias(hoje, 20);
  await app.api('PATCH', `/veiculos/${bau}/disponibilidade`, { indisponiveis: [ocupado, somarDias(ocupado, 1)] }, carla.token);
  const r = await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: ocupado }, duda.token);
  assert.equal(r.status, 409);
  assert.equal(r.dados.codigo, 'indisponivel');
  assert.equal(r.dados.proximaDataLivre, somarDias(ocupado, 2));
  assert.match(r.dados.erro, /próxima data livre/);
  assert.ok(r.dados.alternativas.length >= 1, 'oferece outro baú que aceita móveis');
  assert.ok(r.dados.alternativas.every((a) => a.id !== idBau));
  // período que encosta num dia ocupado também barra
  assert.equal((await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: somarDias(ocupado, -1), dataFim: ocupado }, duda.token)).status, 409);
  // veículo pausado: indisponível
  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'pausado' }, carla.token);
  assert.equal((await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: somarDias(hoje, 30) }, duda.token)).dados.codigo, 'indisponivel');
  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'ativo' }, carla.token);
});

test('proposta aceita vira operação persistida e ocupa a agenda do veículo', async () => {
  const pedido = globalThis.__pedidoDuda;
  assert.equal((await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 150000 }, duda.token)).status, 404, 'quem pediu não faz proposta');
  assert.equal((await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 0 }, carla.token)).dados.codigo, 'valor');
  const p = await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 150000, mensagem: 'Levo no dia combinado.' }, carla.token);
  assert.equal(p.status, 201, JSON.stringify(p.dados));

  const env = (await app.api('GET', '/orcamentos?papel=enviados', null, duda.token)).dados.find((o) => o.id === pedido);
  assert.equal(env.status, 'proposta');
  assert.equal(env.proposta.valorCentavos, 150000);
  assert.equal(env.podeAceitarProposta, true);

  assert.equal((await app.api('POST', `/orcamentos/${pedido}/aceitar`, null, carla.token)).status, 404, 'quem propôs não aceita a própria proposta');
  assert.equal((await app.api('POST', `/orcamentos/${pedido}/aceitar`, null, beto.token)).status, 404, 'terceiros não aceitam');
  assert.equal((await app.api('PATCH', `/orcamentos/${pedido}`, { status: 'respondido' }, carla.token)).dados.codigo, 'tem_proposta');

  const ok = await app.api('POST', `/orcamentos/${pedido}/aceitar`, null, duda.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal(ok.dados.status, 'fechado');
  assert.ok(ok.dados.operacaoId);
  assert.equal((await app.api('POST', `/orcamentos/${pedido}/aceitar`, null, duda.token)).status, 409, 'não aceita duas vezes');

  for (const t of [duda.token, carla.token]) {
    const ops = (await app.api('GET', '/operacoes', null, t)).dados.itens;
    assert.equal(ops.length, 1);
    assert.equal(ops[0].id, ok.dados.operacaoId);
    assert.equal(ops[0].estado, 'contratado');
    assert.equal(ops[0].valorCentavos, 150000);
    assert.equal(ops[0].destino, 'Água Boa - MT');
  }
  assert.equal((await app.api('GET', '/operacoes', null, beto.token)).dados.itens.length, 0, 'só os participantes veem');
  assert.equal((await app.api('GET', '/operacoes', null, duda.token)).dados.itens[0].papel, 'contratante');
  assert.equal((await app.api('GET', '/operacoes', null, carla.token)).dados.itens[0].papel, 'prestador');

  // a data da operação agora está ocupada na agenda do veículo
  const dia = somarDias(hoje, 10);
  const novo = await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: dia }, beto.token);
  assert.equal(novo.status, 409);
  assert.equal(novo.dados.codigo, 'indisponivel');
  // pedido encerrado é histórico: não muda mais
  assert.equal((await app.api('PATCH', `/orcamentos/${pedido}`, { status: 'cancelado' }, duda.token)).dados.codigo, 'orcamento_encerrado');
  // avaliar exige negócio concluído (veja operacao_ciclo.test.js para o ciclo completo)
  assert.equal((await app.api('POST', `/orcamentos/${pedido}/avaliacao`, { nota: 5 }, duda.token)).dados.codigo, 'nao_concluido');
});

test('fechar negócio pelo caminho antigo também gera operação, uma só', async () => {
  const r = await app.api('POST', `/anuncios/${idBau}/orcamentos`, { carga: 'moveis', dataDesejada: somarDias(hoje, 40), origemCidade: 'Canarana', origemUf: 'MT' }, duda.token);
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  const f = await app.api('PATCH', `/orcamentos/${r.dados.id}`, { status: 'fechado' }, carla.token);
  assert.equal(f.status, 200, JSON.stringify(f.dados));
  assert.ok(f.dados.operacaoId);
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM operacoes WHERE orcamento_id = $1', [r.dados.id])).rows[0].n, 1);
  assert.equal((await app.api('GET', '/operacoes', null, duda.token)).dados.itens.length, 2);
});

test('calculadora de frete: so a partir do Plano Basico (flag em /me)', async () => {
  const { PLANOS, podeUsarCalculadora } = await import('../src/lib/planos.js');
  assert.equal(PLANOS.gratuito.calculadora, false);
  assert.equal(podeUsarCalculadora('gratuito'), false);
  assert.equal(podeUsarCalculadora('basico'), true);
  assert.equal(podeUsarCalculadora('pro'), true);
});
