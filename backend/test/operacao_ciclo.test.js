// Ciclo da operação (iniciar, entregar, confirmar), GPS do motorista por plano e avaliações dos dois lados — com o banco de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let motorista; let ana; let bruno; let intruso; let idAnuncio; let idVeiculo;
const hoje = agoraLocal('America/Cuiaba').data;

async function assinar(whatsappDigitos) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento)
    SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [whatsappDigitos]);
}
/** Cria pedido → proposta → aceite e devolve o id da operação. */
async function negocio(contratante, dia, extra = {}) {
  const p = await app.api('POST', `/anuncios/${idAnuncio}/orcamentos`, { carga: 'graos', dataDesejada: dia, origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT', ...extra }, contratante.token);
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  assert.equal((await app.api('POST', `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 800000 }, motorista.token)).status, 201);
  const a = await app.api('POST', `/orcamentos/${p.dados.id}/aceitar`, null, contratante.token);
  assert.equal(a.status, 200, JSON.stringify(a.dados));
  return { operacaoId: a.dados.operacaoId, orcamentoId: p.dados.id };
}
const post = (token, caminho, corpo) => app.api('POST', caminho, corpo ?? null, token);

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, veiculos, orcamentos, operacoes, conversas, avaliacoes, avaliacoes_contratantes RESTART IDENTITY CASCADE');
  motorista = await app.entrar('(66) 99999-6001', 'fornecedor', 'Marcos Motorista');
  ana = await app.entrar('(66) 99999-6002', 'contratante', 'Ana Básico');
  bruno = await app.entrar('(66) 99999-6003', 'contratante', 'Bruno Gratuito');
  intruso = await app.entrar('(66) 99999-6004', 'contratante', 'Intruso');
  await assinar('5566999996001'); // o motorista vende vários anúncios e roda no Básico
  await assinar('5566999996002'); // Ana acompanha pelo GPS: Básico
  const v = await app.api('POST', '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Graneleira', capacidadeKg: 30000 }, motorista.token);
  idVeiculo = v.dados.id;
  const a = await app.api('POST', '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de grãos graneleiro', precoCentavos: 900, unidade: 'km', veiculoId: idVeiculo }, motorista.token);
  assert.equal(a.status, 201, JSON.stringify(a.dados));
  idAnuncio = a.dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('ciclo completo: iniciar, entregar, confirmar — cada passo só por quem pode, na ordem certa', async () => {
  const { operacaoId, orcamentoId } = await negocio(ana, somarDias(hoje, 3));
  const op = async (token = ana.token) => (await app.api('GET', '/operacoes', null, token)).dados.itens.find((o) => o.id === operacaoId);

  assert.equal((await op()).estado, 'contratado');
  assert.deepEqual((await op(motorista.token)).acoes, ['iniciar', 'cancelar']);
  assert.deepEqual((await op(ana.token)).acoes, ['cancelar']);

  // fora de ordem e por quem não pode
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/entregar`)).dados.codigo, 'estado_operacao');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/iniciar`, {})).dados.codigo, 'papel_operacao', 'quem contratou não inicia');
  assert.equal((await post(intruso.token, `/operacoes/${operacaoId}/iniciar`, {})).status, 404, 'terceiros não enxergam');
  assert.equal((await app.api('POST', '/operacoes/abc/iniciar', {}, motorista.token)).status, 404);

  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/iniciar`, { compartilharLocalizacao: true })).status, 200);
  assert.deepEqual((await op(motorista.token)).acoes, ['entregar']);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/iniciar`, {})).status, 409, 'não inicia duas vezes');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/cancelar`)).status, 409, 'depois de iniciado não cancela');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/confirmar`)).dados.codigo, 'estado_operacao', 'não confirma antes da entrega');

  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/entregar`)).status, 403);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/entregar`)).status, 200);
  assert.equal((await op()).estado, 'aguardando_confirmacao');
  assert.deepEqual((await op(ana.token)).acoes, ['confirmar']);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/confirmar`)).status, 403, 'quem entregou não confirma a própria entrega');

  // nada de avaliar antes de concluir
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 5 })).dados.codigo, 'nao_concluido');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/confirmar`)).status, 200);
  assert.equal((await op()).estado, 'concluido');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/confirmar`)).status, 409);

  // avisos do sistema no chat
  const conversa = (await app.api('GET', '/conversas', null, ana.token)).dados.itens[0].id;
  const avisos = (await app.api('GET', `/conversas/${conversa}/mensagens`, null, ana.token)).dados.itens.filter((m) => m.sistema).map((m) => m.corpo);
  assert.ok(avisos.some((t) => /iniciou o transporte/.test(t)));
  assert.ok(avisos.some((t) => /informou que entregou/.test(t)));
  assert.ok(avisos.some((t) => /Negócio concluído/.test(t)));

  // avaliações dos dois lados, uma vez cada
  assert.equal((await op()).podeAvaliar, true);
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 0 })).status, 400);
  assert.equal((await post(intruso.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 5 })).status, 404, 'quem não participou não avalia');
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 5, comentario: 'Chegou no horário.' })).status, 201);
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 1 })).status, 409);
  assert.equal((await op()).podeAvaliar, false);
  assert.equal((await op(motorista.token)).podeAvaliar, true);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 4, comentario: 'Cliente pontual.' })).status, 201);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/avaliacao`, { nota: 4 })).status, 409);

  // a nota do motorista aparece no anúncio; a de quem contratou fica na reputação de quem pede
  const det = (await app.api('GET', `/anuncios/${idAnuncio}`, null, bruno.token)).dados;
  assert.equal(det.fornecedor.nota, 5);
  assert.equal(det.fornecedor.avaliacoes, 1);
  const pedidoNovo = await app.api('POST', `/anuncios/${idAnuncio}/orcamentos`, { carga: 'graos', dataDesejada: somarDias(hoje, 9) }, ana.token);
  const rec = (await app.api('GET', '/orcamentos?papel=recebidos', null, motorista.token)).dados.find((o) => o.id === pedidoNovo.dados.id);
  assert.deepEqual(rec.outraReputacao, { media: 4, total: 1 });
  await app.api('PATCH', `/orcamentos/${pedidoNovo.dados.id}`, { status: 'cancelado' }, ana.token); // libera Ana para os próximos testes
  // o caminho antigo (por pedido) leva à mesma regra
  assert.equal((await post(ana.token, `/orcamentos/${orcamentoId}/avaliacao`, { nota: 3 })).status, 409);
});

test('cancelar antes de começar devolve as datas à agenda do veículo (só as que a operação ocupou)', async () => {
  const dia = somarDias(hoje, 15);
  const { operacaoId } = await negocio(ana, dia);
  const agenda = async () => (await app.api('GET', '/veiculos', null, motorista.token)).dados.itens.find((v) => v.id === idVeiculo).indisponiveis;
  assert.ok((await agenda()).includes(dia));
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/cancelar`)).status, 200);
  assert.equal((await agenda()).includes(dia), false, 'a data voltou a ficar livre');
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/iniciar`, {})).status, 409, 'cancelado não reabre');
});

test('GPS: só com autorização ao iniciar, só durante o transporte, e quem acompanha precisa do Básico', async () => {
  const { operacaoId } = await negocio(ana, somarDias(hoje, 20), { destinoCidade: 'Querência', destinoUf: 'MT' });
  const ponto = { lat: -12.59, lng: -52.20, precisaoM: 12 }; // perto de Querência
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/localizacao`, ponto)).dados.codigo, 'gps_inativo', 'antes de iniciar');
  assert.equal((await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, ana.token)).dados.motivo, 'nao_compartilha');

  await post(motorista.token, `/operacoes/${operacaoId}/iniciar`, { compartilharLocalizacao: true });
  assert.equal((await post(ana.token, `/operacoes/${operacaoId}/localizacao`, ponto)).status, 403, 'só o motorista envia');
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/localizacao`, { lat: 48, lng: 2 })).dados.codigo, 'localizacao', 'fora do Brasil');
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/localizacao`, { lat: 'x', lng: 1 })).status, 400);

  assert.equal((await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, ana.token)).dados.motivo, 'sem_sinal', 'ainda sem pontos');
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/localizacao`, ponto)).status, 200);
  assert.equal((await post(motorista.token, `/operacoes/${operacaoId}/localizacao`, ponto)).dados.ignorado, true, 'no máximo um ponto a cada 10 s');

  const ver = (await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, ana.token)).dados;
  assert.equal(ver.ativa, true);
  assert.equal(ver.ultima.lat, -12.59);
  assert.equal(ver.desatualizada, false);
  assert.equal(typeof ver.faltamKm, 'number');
  assert.equal(ver.pertoDoDestino, true, 'perto do destino: só sugere confirmar');
  assert.equal((await app.api('GET', '/operacoes', null, ana.token)).dados.itens.find((o) => o.id === operacaoId).estado, 'em_andamento', 'chegar perto não conclui sozinho');

  // sinal antigo: avisa que está desatualizado
  await consulta(`UPDATE operacao_localizacoes SET criado_em = NOW() - INTERVAL '20 minutes' WHERE operacao_id = $1`, [operacaoId]);
  assert.equal((await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, ana.token)).dados.desatualizada, true);

  // privacidade: terceiros não veem
  assert.equal((await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, intruso.token)).status, 404);

  // depois de entregue e concluído, a posição deixa de ser mostrada
  await post(motorista.token, `/operacoes/${operacaoId}/entregar`);
  await post(ana.token, `/operacoes/${operacaoId}/confirmar`);
  assert.deepEqual((await app.api('GET', `/operacoes/${operacaoId}/localizacao`, null, ana.token)).dados, { ativa: false, motivo: 'encerrado' });
});

test('GPS por plano: o Gratuito não acompanha; sem autorização do motorista também não', async () => {
  const gratis = await negocio(bruno, somarDias(hoje, 25));
  await post(motorista.token, `/operacoes/${gratis.operacaoId}/iniciar`, { compartilharLocalizacao: true });
  await post(motorista.token, `/operacoes/${gratis.operacaoId}/localizacao`, { lat: -12.6, lng: -52.2 });
  const r = await app.api('GET', `/operacoes/${gratis.operacaoId}/localizacao`, null, bruno.token);
  assert.equal(r.status, 403);
  assert.equal(r.dados.codigo, 'plano_gps');
  assert.equal(JSON.stringify(r.dados).includes('-12.6'), false, 'a posição não vaza na recusa');
  assert.equal((await app.api('GET', `/operacoes/${gratis.operacaoId}/localizacao`, null, motorista.token)).status, 200, 'o motorista vê a própria posição');

  const semGps = await negocio(ana, somarDias(hoje, 30));
  await post(motorista.token, `/operacoes/${semGps.operacaoId}/iniciar`, { compartilharLocalizacao: false });
  assert.equal((await post(motorista.token, `/operacoes/${semGps.operacaoId}/localizacao`, { lat: -12.6, lng: -52.2 })).dados.codigo, 'gps_inativo');
  assert.equal((await app.api('GET', `/operacoes/${semGps.operacaoId}/localizacao`, null, ana.token)).dados.motivo, 'nao_compartilha');
});
