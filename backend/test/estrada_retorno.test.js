// Na Estrada e Retorno Inteligente com o banco de verdade: rota com validade, cargas abertas, oferta do motorista e aceite que vira operação.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let marcos; let lia; let paulo; let intruso; let graneleiro; let bau; let rota; let carga;
const hoje = agoraLocal('America/Cuiaba').data;
const saida = somarDias(hoje, 2);
const trecho = { origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' };
const post = (token, caminho, corpo) => app.api('POST', caminho, corpo ?? null, token);

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, pedidos_carga, interesses_carga, conversas, operacoes, anuncios, orcamentos, avaliacoes, avaliacoes_contratantes RESTART IDENTITY CASCADE');
  marcos = await app.entrar('(66) 99999-7001', 'fornecedor', 'Marcos Motorista');
  lia = await app.entrar('(66) 99999-7002', 'contratante', 'Lia Produtora');
  paulo = await app.entrar('(66) 99999-7003', 'contratante', 'Paulo Cliente');
  intruso = await app.entrar('(66) 99999-7004', 'fornecedor', 'Intruso');
  graneleiro = (await post(marcos.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Graneleira', capacidadeKg: 30000 })).dados.id;
  bau = (await post(marcos.token, '/veiculos', { tipo: 'bau', marcaModelo: 'VW Delivery', capacidadeKg: 6000 })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('Na Estrada: publica a rota em poucos campos; datas, cidades e veículo são conferidos', async () => {
  const ok = await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida, desvioKm: 80 });
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  rota = ok.dados.id;
  assert.equal(ok.dados.situacao, 'ativa');
  assert.equal(ok.dados.origem, 'Água Boa - MT');

  assert.equal((await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, origemCidade: 'Lugar Nenhum', saida })).dados.codigo, 'origem');
  assert.equal((await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, destinoCidade: 'Água Boa', saida })).dados.codigo, 'destino', 'origem igual ao destino');
  assert.equal((await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida: somarDias(hoje, -1) })).dados.codigo, 'saida');
  assert.equal((await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida: somarDias(hoje, 40) })).dados.codigo, 'saida');
  assert.equal((await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida, desvioKm: 900 })).dados.codigo, 'desvio');
  assert.equal((await post(intruso.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida })).status, 403, 'veículo de outra pessoa');
  await post(marcos.token, `/veiculos/${bau}/status`.replace('/status', '/status'), null);
  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'pausado' }, marcos.token);
  assert.equal((await post(marcos.token, '/estrada', { veiculoId: bau, ...trecho, saida })).dados.codigo, 'veiculo_pausado');
  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'ativo' }, marcos.token);

  const minhas = (await app.api('GET', '/estrada/minhas', null, marcos.token)).dados.itens;
  assert.equal(minhas.length, 1);
  assert.equal(minhas[0].veiculo.marcaModelo, 'Randon Graneleira');
});

test('carga aberta: valida os dados e conta no limite de pedidos do plano Gratuito', async () => {
  const base = { carga: 'graos', pesoKg: 20000, ...trecho, dataDesejada: saida };
  assert.equal((await post(lia.token, '/cargas', { ...base, carga: 'inventada' })).dados.codigo, 'carga');
  assert.equal((await post(lia.token, '/cargas', { ...base, pesoKg: -5 })).dados.codigo, 'peso');
  assert.equal((await post(lia.token, '/cargas', { ...base, dataDesejada: somarDias(hoje, -2) })).dados.codigo, 'data');
  assert.equal((await post(lia.token, '/cargas', { ...base, destinoCidade: 'Água Boa' })).dados.codigo, 'destino');
  const ok = await post(lia.token, '/cargas', base);
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  carga = ok.dados.id;
  assert.equal(ok.dados.situacao, 'aberta');
  assert.equal((await app.api('GET', '/me', null, lia.token)).dados.uso.pedidosAtivos, 1);

  // mais duas e a quarta é barrada (Gratuito: 3 pedidos de transporte ativos, somando cargas abertas)
  const outra = await post(lia.token, '/cargas', { carga: 'eletrodomesticos', ...trecho, dataDesejada: saida });
  const longe = await post(lia.token, '/cargas', { carga: 'graos', ...trecho, dataDesejada: somarDias(hoje, 20) });
  assert.equal(outra.status, 201); assert.equal(longe.status, 201);
  const quarta = await post(lia.token, '/cargas', base);
  assert.equal(quarta.status, 403);
  assert.equal(quarta.dados.codigo, 'limite_plano');
  // cancelar libera a vaga
  assert.equal((await post(lia.token, `/cargas/${longe.dados.id}/cancelar`)).status, 200);
  assert.equal((await post(lia.token, '/cargas', { ...base, carga: 'insumos' })).status, 201);
  assert.equal((await post(paulo.token, `/cargas/${carga}/cancelar`)).status, 404, 'só o dono cancela');
});

test('Retorno Inteligente: sugere só cargas que o veículo aceita, na data e na região', async () => {
  const r = (await app.api('GET', `/estrada/${rota}/retorno`, null, marcos.token)).dados;
  assert.equal(r.rota.situacao, 'ativa');
  const ids = r.itens.map((i) => i.id);
  assert.ok(ids.includes(carga), 'a carga de grãos na mesma rota combina');
  const grao = r.itens.find((i) => i.id === carga);
  assert.equal(grao.cargaNome, 'Grãos');
  assert.equal(grao.contratante, 'Lia', 'só o primeiro nome');
  assert.equal(grao.pontos, 100);
  const outras = r.itens.filter((i) => i.id !== carga).map((i) => i.cargaNome);
  assert.equal(outras.includes('Geladeiras e eletrodomésticos'), false, 'graneleiro não leva geladeira');
  assert.equal(r.itens.some((i) => i.dataDesejada === somarDias(hoje, 20)), false, 'data longe da saída fica de fora');
  assert.equal((await app.api('GET', `/estrada/${rota}/retorno`, null, intruso.token)).status, 404, 'só o dono da rota vê');
  assert.equal((await app.api('GET', '/estrada/abc/retorno', null, marcos.token)).status, 404);
});

test('feed público de rotas: filtra por carga e data e não expõe contato nem posição', async () => {
  const vista = (q) => app.api('GET', `/estrada?${new URLSearchParams(q)}`, null, lia.token);
  const todos = (await vista({})).dados.itens;
  assert.equal(todos.length, 1);
  assert.equal(todos[0].origem, 'Água Boa - MT');
  assert.equal(todos[0].motorista.linha, 'Marcos Motorista — Água Boa-MT');
  assert.equal(/whatsapp|telefone|cpf|lat|lng/i.test(JSON.stringify(todos[0])), false);
  assert.equal((await vista({ carga: 'graos' })).dados.itens.length, 1);
  assert.equal((await vista({ carga: 'eletrodomesticos' })).dados.itens.length, 0, 'veículo que não aceita a carga não aparece');
  assert.equal((await vista({ data: saida })).dados.itens.length, 1);
  assert.equal((await vista({ data: somarDias(saida, 5) })).dados.itens.length, 0);
  assert.equal((await vista({ origemCidade: 'Canarana', origemUf: 'MT' })).dados.itens.length, 1, 'dentro do desvio de 80 km');
  assert.equal((await vista({ origemCidade: 'São Paulo', origemUf: 'SP' })).dados.itens.length, 0);
  assert.equal((await app.api('GET', '/estrada', null, marcos.token)).dados.itens.length, 0, 'não vê a própria rota');
});

test('convite e oferta: abrem a conversa, avisam a outra pessoa e exigem veículo compatível', async () => {
  const rotas = (await app.api('GET', `/cargas/${carga}/rotas`, null, lia.token)).dados.itens;
  assert.equal(rotas.length, 1);
  assert.equal(rotas[0].rotaId, rota);
  const conv = await post(lia.token, `/cargas/${carga}/convite`, { rotaId: rota });
  assert.equal(conv.status, 200, JSON.stringify(conv.dados));
  const msgs = (await app.api('GET', `/conversas/${conv.dados.conversaId}/mensagens`, null, marcos.token)).dados.itens;
  assert.match(msgs[0].corpo, /Lia chamou você para levar grãos de Água Boa para Querência/);
  assert.equal((await post(intruso.token, `/cargas/${carga}/convite`, { rotaId: rota })).status, 404, 'só o dono da carga convida');

  // oferta com veículo que não leva grãos: barrada
  const ruim = await post(marcos.token, `/cargas/${carga}/interesse`, { veiculoId: bau, valorCentavos: 900000 });
  assert.equal(ruim.status, 409);
  assert.equal(ruim.dados.codigo, 'carga_incompativel');
  assert.equal((await post(intruso.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, valorCentavos: 900000 })).status, 403, 'veículo alheio');
  assert.equal((await post(marcos.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, valorCentavos: 0 })).dados.codigo, 'valor');
  assert.equal((await post(lia.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, valorCentavos: 900000 })).dados.codigo, 'propria_carga');
  // peso maior que a capacidade
  const pesada = await post(paulo.token, '/cargas', { carga: 'graos', pesoKg: 50000, ...trecho, dataDesejada: saida });
  assert.equal((await post(marcos.token, `/cargas/${pesada.dados.id}/interesse`, { veiculoId: graneleiro, valorCentavos: 100 })).dados.codigo, 'capacidade');

  const ok = await post(marcos.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, rotaId: rota, valorCentavos: 900000 });
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal(ok.dados.conversaId, conv.dados.conversaId, 'reaproveita a conversa do convite');
  const de_novo = await post(marcos.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, rotaId: rota, valorCentavos: 850000 });
  assert.equal(de_novo.dados.atualizado, true, 'mudar o valor atualiza a mesma oferta');

  const interesses = (await app.api('GET', `/cargas/${carga}/interesses`, null, lia.token)).dados.itens;
  assert.equal(interesses.length, 1);
  assert.equal(interesses[0].valorCentavos, 850000);
  assert.match(interesses[0].veiculo, /Randon Graneleira/);
  assert.equal((await app.api('GET', `/cargas/${carga}/interesses`, null, intruso.token)).status, 404);
  assert.equal((await app.api('GET', '/cargas/ofertas', null, marcos.token)).dados.itens[0].status, 'enviada');
  assert.equal((await app.api('GET', '/cargas/minhas', null, lia.token)).dados.itens.find((c) => c.id === carga).interesses, 1);
});

test('aceitar a oferta fecha a carga, recusa as outras, cria a operação e ocupa a agenda', async () => {
  // um segundo motorista também se oferece
  const v2 = (await post(intruso.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Outra Graneleira', capacidadeKg: 28000 })).dados.id;
  await post(intruso.token, `/cargas/${carga}/interesse`, { veiculoId: v2, valorCentavos: 950000 });
  const lista = (await app.api('GET', `/cargas/${carga}/interesses`, null, lia.token)).dados.itens;
  const doMarcos = lista.find((i) => i.motorista.id === marcos.id);
  const doIntruso = lista.find((i) => i.motorista.id === intruso.id);

  assert.equal((await post(marcos.token, `/interesses/${doMarcos.id}/aceitar`)).status, 404, 'o motorista não aceita a própria oferta');
  assert.equal((await post(paulo.token, `/interesses/${doMarcos.id}/aceitar`)).status, 404);
  const ok = await post(lia.token, `/interesses/${doMarcos.id}/aceitar`);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.ok(ok.dados.operacaoId);
  assert.equal((await post(lia.token, `/interesses/${doMarcos.id}/aceitar`)).status, 409, 'não aceita duas vezes');
  assert.equal((await post(lia.token, `/interesses/${doIntruso.id}/aceitar`)).dados.codigo, 'carga_encerrada');

  const depois = (await app.api('GET', `/cargas/${carga}/interesses`, null, lia.token)).dados.itens;
  assert.equal(depois.find((i) => i.id === doMarcos.id).status, 'aceita');
  assert.equal(depois.find((i) => i.id === doIntruso.id).status, 'recusada');
  assert.equal((await app.api('GET', '/cargas/minhas', null, lia.token)).dados.itens.find((c) => c.id === carga).situacao, 'atendida');
  assert.equal((await post(marcos.token, `/cargas/${carga}/interesse`, { veiculoId: graneleiro, valorCentavos: 100 })).status, 404, 'carga atendida some');

  for (const t of [lia.token, marcos.token]) {
    const op = (await app.api('GET', '/operacoes', null, t)).dados.itens.find((o) => o.id === ok.dados.operacaoId);
    assert.ok(op);
    assert.equal(op.estado, 'contratado');
    assert.equal(op.valorCentavos, 850000);
    assert.equal(op.destino, 'Querência - MT');
    assert.equal(op.cargaNome, 'Grãos');
  }
  const agenda = (await app.api('GET', '/veiculos', null, marcos.token)).dados.itens.find((v) => v.id === graneleiro).indisponiveis;
  assert.ok(agenda.includes(saida), 'a data da carga ocupou a agenda do veículo');
  // a rota continua publicada, mas a carga atendida não é mais sugerida
  assert.equal((await app.api('GET', `/estrada/${rota}/retorno`, null, marcos.token)).dados.itens.some((i) => i.id === carga), false);
  globalThis.__opCarga = ok.dados.operacaoId;
});

test('a operação da carga segue o mesmo ciclo, com avisos no chat e avaliação dos dois lados', async () => {
  const id = globalThis.__opCarga;
  assert.equal((await post(marcos.token, `/operacoes/${id}/iniciar`, {})).status, 200);
  assert.equal((await post(marcos.token, `/operacoes/${id}/entregar`)).status, 200);
  assert.equal((await post(lia.token, `/operacoes/${id}/confirmar`)).status, 200);
  const conversa = (await app.api('GET', '/conversas', null, lia.token)).dados.itens.find((c) => /Carga:/.test(c.titulo));
  const avisos = (await app.api('GET', `/conversas/${conversa.id}/mensagens`, null, lia.token)).dados.itens.filter((m) => m.sistema).map((m) => m.corpo);
  assert.ok(avisos.some((t) => /aceitou a oferta/.test(t)));
  assert.ok(avisos.some((t) => /iniciou o transporte/.test(t)));
  assert.ok(avisos.some((t) => /Negócio concluído/.test(t)));
  assert.equal((await post(lia.token, `/operacoes/${id}/avaliacao`, { nota: 5, comentario: 'Entregou certinho.' })).status, 201);
  assert.equal((await post(lia.token, `/operacoes/${id}/avaliacao`, { nota: 1 })).status, 409, 'uma avaliação por operação, mesmo sem pedido de orçamento');
  assert.equal((await post(marcos.token, `/operacoes/${id}/avaliacao`, { nota: 4 })).status, 201);
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM avaliacoes WHERE operacao_id = $1', [id])).rows[0].n, 1);
});

test('a rota some sozinha depois da data e pode ser cancelada antes', async () => {
  const r2 = await post(marcos.token, '/estrada', { veiculoId: graneleiro, ...trecho, saida: somarDias(hoje, 5) });
  assert.equal((await app.api('GET', '/estrada', null, lia.token)).dados.itens.length, 2);
  assert.equal((await post(intruso.token, `/estrada/${r2.dados.id}/cancelar`)).status, 404, 'só o dono cancela');
  assert.equal((await post(marcos.token, `/estrada/${r2.dados.id}/cancelar`)).status, 200);
  assert.equal((await app.api('GET', '/estrada', null, lia.token)).dados.itens.length, 1, 'cancelada sai do feed');

  await consulta(`UPDATE rotas_estrada SET saida = CURRENT_DATE - 3, expira_em = CURRENT_DATE - 3 WHERE id = $1`, [rota]);
  assert.equal((await app.api('GET', '/estrada', null, lia.token)).dados.itens.length, 0, 'expirada sai do feed');
  const minhas = (await app.api('GET', '/estrada/minhas', null, marcos.token)).dados.itens;
  assert.equal(minhas.find((r) => r.id === rota).situacao, 'expirada');
  assert.equal((await app.api('GET', `/estrada/${rota}/retorno`, null, marcos.token)).dados.itens.length, 0);
});

test('teto técnico de rotas ativas por pessoa', async () => {
  let barrado = null;
  for (let i = 0; i < 12 && !barrado; i++) {
    const r = await post(marcos.token, '/estrada', { veiculoId: bau, ...trecho, saida: somarDias(hoje, 1 + (i % 20)) }); // o baú não tem agenda ocupada
    if (r.status === 409) barrado = r;
  }
  assert.ok(barrado);
  assert.equal(barrado.dados.codigo, 'muitas_rotas');
});
