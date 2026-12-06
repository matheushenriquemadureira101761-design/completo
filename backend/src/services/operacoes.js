// Proposta, aceitação e operação: o "combinado" persistido no servidor.
import { consulta, transacao } from '../db.js';
import { ErroApp, conferirValorVisto } from '../lib/erros.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { somarDias } from '../lib/datas.js';
import { CARGAS, disponivelNaData } from '../lib/veiculos.js';
import { avisarNoPedido, avisarNaOperacao, exigirSemContatoPrivado } from './chat.js';
import { exigirSemContatoNoTexto } from '../lib/contato.js';
import { primeiroNome, planoDo } from './assinaturas.js';
import { PLANOS } from '../lib/planos.js';
import { papelNaFrota, frotasDaPessoa } from './frota.js';
import { coordenadas } from '../lib/distancia.js';
import { rotaPorEstrada } from './trajeto.js';

const ENCERRADOS = ['fechado', 'recusado', 'cancelado'];
export const estaEncerrado = (status) => ENCERRADOS.includes(status);

/** Todas as datas de um período (no máximo 60 dias, para não bloquear a agenda por engano). */
function diasDoPeriodo(inicio, fim) {
  if (!inicio) return [];
  const dias = [];
  for (let d = inicio; d <= (fim || inicio) && dias.length < 60; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

/**
 * Cria a operação do negócio fechado (uma só por pedido) e ocupa a agenda do veículo naquelas datas.
 * Roda dentro da transação de quem fecha o negócio.
 */
export async function criarOperacao(db, orcamentoId) {
  const o = (await db.query(
    `SELECT o.*, a.titulo FROM orcamentos o JOIN anuncios a ON a.id = o.anuncio_id WHERE o.id = $1`, [orcamentoId])).rows[0];
  const { rows } = await db.query(
    `INSERT INTO operacoes (orcamento_id, anuncio_id, contratante_id, prestador_id, veiculo_id, titulo, origem_cidade, origem_uf, destino_cidade, destino_uf,
                            carga, data_servico, data_fim, valor_centavos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (orcamento_id) DO NOTHING RETURNING id`,
    [o.id, o.anuncio_id, o.contratante_id, o.fornecedor_id, o.veiculo_id, o.titulo, o.origem_cidade, o.origem_uf, o.destino_cidade, o.destino_uf,
      o.carga, o.data_desejada, o.data_fim, o.proposta_centavos]);
  if (!rows.length) return null; // já existia
  const dias = diasDoPeriodo(o.data_desejada, o.data_fim);
  if (o.veiculo_id && dias.length) {
    // Guarda quais datas ESTA operação ocupou, para devolvê-las à agenda se ela for cancelada.
    const atuais = (await db.query('SELECT indisponiveis FROM veiculos WHERE id = $1', [o.veiculo_id])).rows[0]?.indisponiveis ?? [];
    const novas = dias.filter((d) => !atuais.includes(d));
    await db.query(
      `UPDATE veiculos SET indisponiveis = ARRAY(SELECT DISTINCT d FROM unnest(indisponiveis || $2::text[]) AS d ORDER BY d), atualizado_em = NOW() WHERE id = $1`,
      [o.veiculo_id, dias]);
    await db.query('UPDATE operacoes SET dias_bloqueados = $2 WHERE id = $1', [rows[0].id, novas]);
  }
  if (o.veiculo_id) await db.query('UPDATE operacoes SET motorista_id = (SELECT motorista_id FROM veiculos WHERE id = $2) WHERE id = $1', [rows[0].id, o.veiculo_id]);
  return Number(rows[0].id);
}

/** Reconfere a agenda do veículo na hora de fechar: outro negócio pode ter ocupado a data depois do pedido (evita reserva em dobro). */
async function exigirAgendaLivre(db, o) {
  if (!o.veiculo_id || !o.data_desejada) return;
  const v = (await db.query('SELECT * FROM veiculos WHERE id = $1 FOR UPDATE', [o.veiculo_id])).rows[0];
  if (!v) return;
  const veic = { status: v.status, cargas: v.cargas, disponivelEm: v.disponivel_em, indisponiveis: v.indisponiveis };
  for (const d of diasDoPeriodo(o.data_desejada, o.data_fim)) {
    if (!disponivelNaData(veic, d)) throw new ErroApp(409, 'Este veículo já está reservado para essas datas por outro negócio.', 'veiculo_ocupado');
  }
}

/** O fornecedor responde a um pedido com um valor. */
export async function fazerProposta(usuario, orcamentoId, { valorCentavos, mensagem = '' }) {
  const c = Number(valorCentavos);
  if (!Number.isInteger(c) || c <= 0 || c > 100000000) throw new ErroApp(400, 'Confira o valor da proposta.', 'valor');
  const texto = String(mensagem ?? '').trim().replace(/\s+/g, ' ').slice(0, 400);
  if (texto && temPalavraProibida(texto)) throw new ErroApp(400, 'A mensagem tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');
  const o = (await consulta('SELECT * FROM orcamentos WHERE id = $1', [orcamentoId])).rows[0];
  if (!o || String(o.fornecedor_id) !== String(usuario.id)) throw new ErroApp(404, 'Pedido não encontrado.', 'orcamento_inexistente');
  await exigirSemContatoPrivado(usuario, o.contratante_id, texto);
  if (!['enviado', 'respondido', 'proposta'].includes(o.status)) throw new ErroApp(409, 'Este pedido já foi encerrado.', 'orcamento_encerrado');
  // O status entra na própria condição: se o outro lado aceitou ou recusou neste meio tempo, a proposta não "reabre" o pedido.
  const mudou = await consulta(
    `UPDATE orcamentos SET status = 'proposta', proposta_centavos = $2, proposta_mensagem = $3, proposta_em = NOW(), atualizado_em = NOW()
     WHERE id = $1 AND status IN ('enviado', 'respondido', 'proposta') RETURNING id`,
    [orcamentoId, c, texto || null]);
  if (!mudou.rowCount) throw new ErroApp(409, 'Este pedido já foi encerrado.', 'orcamento_encerrado');
  const reais = (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  await avisarNoPedido(orcamentoId, { corpo: `${primeiroNome(usuario.nome)} enviou uma proposta de ${reais}.`, paraContratante: true, titulo: 'Você recebeu uma proposta' });
  return { id: Number(orcamentoId), status: 'proposta', valorCentavos: c };
}

/** Quem pediu aceita a proposta: o negócio é fechado e a operação nasce, tudo ou nada. */
export { exigirAgendaLivre };

export async function aceitarProposta(usuario, orcamentoId, valorVisto) {
  const r = await transacao(async (db) => {
    const o = (await db.query('SELECT * FROM orcamentos WHERE id = $1 FOR UPDATE', [orcamentoId])).rows[0];
    if (!o || String(o.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Pedido não encontrado.', 'orcamento_inexistente');
    if (o.status !== 'proposta') throw new ErroApp(409, 'Não há proposta para aceitar neste pedido.', 'sem_proposta');
    // O valor que a pessoa viu na tela precisa ser o valor atual: se o outro lado mudou o preço agora há pouco, não fecha sem ela ver.
    conferirValorVisto(valorVisto, o.proposta_centavos);
    await exigirAgendaLivre(db, o);
    await db.query(`UPDATE orcamentos SET status = 'fechado', atualizado_em = NOW() WHERE id = $1`, [orcamentoId]);
    const operacaoId = await criarOperacao(db, orcamentoId);
    return { id: Number(orcamentoId), status: 'fechado', operacaoId };
  });
  await avisarNoPedido(orcamentoId, { corpo: `${primeiroNome(usuario.nome)} aceitou a proposta. Negócio fechado!`, paraContratante: false, titulo: 'Proposta aceita' });
  return r;
}

const rotuloCidade = (c, u) => (c ? `${c} - ${u}` : null);

export const ESTADOS_OPERACAO = {
  contratado: 'Contratado', em_andamento: 'Em andamento', aguardando_confirmacao: 'Aguardando confirmação', concluido: 'Concluído', cancelado: 'Cancelado',
};

/** Quem pode fazer o quê em cada estado. O app só mostra os botões; quem confere é o servidor. */
function acoesPossiveis(op, papel) {
  const a = [];
  if (['prestador', 'motorista'].includes(papel) && op.estado === 'contratado') a.push('iniciar');
  if (['prestador', 'motorista'].includes(papel) && op.estado === 'em_andamento') a.push('entregar');
  if (papel === 'contratante' && op.estado === 'aguardando_confirmacao') a.push('confirmar');
  if (op.estado === 'contratado' && papel !== 'motorista') a.push('cancelar');
  return a;
}

/** Operações em que a pessoa é contratante ou prestador. */
export async function listarOperacoes(usuario) {
  const frotas = await frotasDaPessoa(usuario.id);
  const gestorDe = frotas.filter((f) => f.papel === 'gestor').map((f) => f.donoId);
  const motoristaDe = new Set(frotas.filter((f) => f.papel === 'motorista').map((f) => f.donoId));
  const { rows } = await consulta(
    `SELECT op.*, COALESCE(uc.nome_empresa, uc.nome) AS contratante_nome, COALESCE(up.nome_empresa, up.nome) AS prestador_nome, um.nome AS motorista_nome,
            (op.concluida_em IS NOT NULL AND (
               (op.contratante_id = $1 AND NOT EXISTS (SELECT 1 FROM avaliacoes av WHERE av.operacao_id = op.id OR av.orcamento_id = op.orcamento_id))
            OR (op.prestador_id = $1 AND NOT EXISTS (SELECT 1 FROM avaliacoes_contratantes ac WHERE ac.operacao_id = op.id)))) AS pode_avaliar
     FROM operacoes op
     LEFT JOIN usuarios uc ON uc.id = op.contratante_id LEFT JOIN usuarios up ON up.id = op.prestador_id LEFT JOIN usuarios um ON um.id = op.motorista_id
     WHERE op.contratante_id = $1 OR op.prestador_id = $1 OR op.motorista_id = $1 OR op.prestador_id = ANY($2::bigint[]) ORDER BY op.criado_em DESC LIMIT 100`, [usuario.id, gestorDe]);
  const meus = rows.filter((op) => String(op.contratante_id) === String(usuario.id) || String(op.prestador_id) === String(usuario.id)
    || gestorDe.includes(String(op.prestador_id)) || (String(op.motorista_id) === String(usuario.id) && motoristaDe.has(String(op.prestador_id))));
  return meus.map((op) => {
    const papel = String(op.contratante_id) === String(usuario.id) ? 'contratante' : String(op.prestador_id) === String(usuario.id) || gestorDe.includes(String(op.prestador_id)) ? 'prestador' : 'motorista';
    return {
      id: Number(op.id), orcamentoId: op.orcamento_id ? Number(op.orcamento_id) : null, anuncioId: op.anuncio_id ? Number(op.anuncio_id) : null,
      titulo: op.titulo, estado: op.estado, estadoNome: ESTADOS_OPERACAO[op.estado], papel,
      outroNome: papel === 'contratante' ? op.prestador_nome : op.contratante_nome,
      origem: rotuloCidade(op.origem_cidade, op.origem_uf), destino: rotuloCidade(op.destino_cidade, op.destino_uf),
      carga: op.carga, cargaNome: op.carga ? CARGAS[op.carga]?.nome ?? op.carga : null,
      dataServico: op.data_servico, dataFim: op.data_fim, valorCentavos: op.valor_centavos, veiculoId: op.veiculo_id ? Number(op.veiculo_id) : null,
      motorista: op.motorista_nome ?? null, compartilhaGps: op.compartilha_gps, acoes: acoesPossiveis(op, papel), podeAvaliar: op.pode_avaliar, criadoEm: op.criado_em,
    };
  });
}

// ---------------- Ciclo da operação ----------------
async function daPessoa(usuario, id, db = { query: consulta }) {
  const op = (await db.query('SELECT * FROM operacoes WHERE id = $1', [id])).rows[0];
  const nao = () => new ErroApp(404, 'Negócio não encontrado.', 'operacao_inexistente');
  if (!op) throw nao();
  if (String(op.contratante_id) === String(usuario.id)) return { op, papel: 'contratante' };
  if (String(op.prestador_id) === String(usuario.id)) return { op, papel: 'prestador' };
  // Frota (Plano Pró): o gestor age pela empresa; o motorista só no negócio designado a ele.
  const naFrota = await papelNaFrota(op.prestador_id, usuario.id);
  if (naFrota === 'gestor') return { op, papel: 'prestador' };
  if (naFrota === 'motorista' && String(op.motorista_id) === String(usuario.id)) return { op, papel: 'motorista' };
  throw nao();
}

const soPapel = (papel, certo, mensagem) => { if (!(Array.isArray(certo) ? certo : [certo]).includes(papel)) throw new ErroApp(403, mensagem, 'papel_operacao'); };
const estadoCerto = (op, estado, mensagem) => { if (op.estado !== estado) throw new ErroApp(409, mensagem, 'estado_operacao', { estado: op.estado }); };

async function mudarEstado(id, de, para, coluna) {
  const r = await consulta(`UPDATE operacoes SET estado = $3, ${coluna} = NOW(), atualizado_em = NOW() WHERE id = $1 AND estado = $2 RETURNING id`, [id, de, para]);
  if (!r.rowCount) throw new ErroApp(409, 'Este negócio acabou de mudar. Atualize a tela.', 'estado_operacao');
}

/** O motorista inicia o transporte, de forma explícita, e decide se compartilha a localização. */
export async function iniciarOperacao(usuario, id, { compartilharLocalizacao = false } = {}) {
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, ['prestador', 'motorista'], 'Só quem presta o serviço pode iniciar.');
  estadoCerto(op, 'contratado', 'Este negócio não está mais aguardando o início.');
  await consulta('UPDATE operacoes SET compartilha_gps = $2 WHERE id = $1', [id, compartilharLocalizacao === true]);
  await mudarEstado(id, 'contratado', 'em_andamento', 'iniciada_em');
  await avisarNaOperacao(op, { corpo: `${primeiroNome(usuario.nome)} iniciou o transporte.${compartilharLocalizacao === true ? ' A localização está sendo compartilhada.' : ''}`, paraContratante: true, titulo: 'Transporte iniciado' });
  return { id: Number(id), estado: 'em_andamento' };
}

/** O motorista informa que entregou; quem contratou ainda precisa confirmar. Parar no caminho não encerra nada. */
export async function entregarOperacao(usuario, id) {
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, ['prestador', 'motorista'], 'Só quem presta o serviço informa a entrega.');
  estadoCerto(op, 'em_andamento', 'O transporte ainda não foi iniciado ou já foi entregue.');
  await mudarEstado(id, 'em_andamento', 'aguardando_confirmacao', 'entregue_em');
  await avisarNaOperacao(op, { corpo: `${primeiroNome(usuario.nome)} informou que entregou. Confirme o recebimento.`, paraContratante: true, titulo: 'Entrega informada' });
  return { id: Number(id), estado: 'aguardando_confirmacao' };
}

/** Quem contratou confirma o recebimento: só aqui o negócio é concluído (e as avaliações liberam). */
export async function confirmarOperacao(usuario, id) {
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, 'contratante', 'Só quem contratou confirma o recebimento.');
  estadoCerto(op, 'aguardando_confirmacao', 'Não há entrega para confirmar.');
  await mudarEstado(id, 'aguardando_confirmacao', 'concluido', 'concluida_em');
  await avisarNaOperacao(op, { corpo: `${primeiroNome(usuario.nome)} confirmou o recebimento. Negócio concluído! Vocês já podem se avaliar.`, paraContratante: false, titulo: 'Negócio concluído' });
  return { id: Number(id), estado: 'concluido' };
}

/** Qualquer lado cancela antes de começar. As datas voltam para a agenda do veículo (só as que esta operação ocupou). */
export async function cancelarOperacao(usuario, id) {
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, ['prestador', 'contratante'], 'O motorista não cancela o negócio. Fale com a gestão da frota.');
  estadoCerto(op, 'contratado', 'Só dá para cancelar antes de o transporte começar.');
  await transacao(async (db) => {
    const r = await db.query(`UPDATE operacoes SET estado = 'cancelado', cancelada_em = NOW(), atualizado_em = NOW() WHERE id = $1 AND estado = 'contratado' RETURNING id`, [id]);
    if (!r.rowCount) throw new ErroApp(409, 'Este negócio acabou de mudar. Atualize a tela.', 'estado_operacao');
    // Cancelar desfaz o que o fechamento fez: o pedido deixa de aparecer como "Fechado" e a carga aberta volta a receber ofertas (se a data ainda vale).
    if (op.orcamento_id) await db.query(`UPDATE orcamentos SET status = 'cancelado', atualizado_em = NOW() WHERE id = $1 AND status = 'fechado'`, [op.orcamento_id]);
    if (op.pedido_carga_id) {
      await db.query(`UPDATE interesses_carga SET status = 'cancelada' WHERE pedido_carga_id = $1 AND status = 'aceita'`, [op.pedido_carga_id]);
      await db.query(`UPDATE pedidos_carga SET status = 'aberta' WHERE id = $1 AND status = 'atendida' AND expira_em >= CURRENT_DATE`, [op.pedido_carga_id]);
    }
    if (op.veiculo_id && op.dias_bloqueados?.length) {
      await db.query(`UPDATE veiculos SET indisponiveis = ARRAY(SELECT d FROM unnest(indisponiveis) AS d WHERE NOT d = ANY($2::text[])), atualizado_em = NOW() WHERE id = $1`, [op.veiculo_id, op.dias_bloqueados]);
    }
  });
  await avisarNaOperacao(op, { corpo: `${primeiroNome(usuario.nome)} cancelou o negócio.`, paraContratante: String(op.contratante_id) !== String(usuario.id), titulo: 'Negócio cancelado' });
  return { id: Number(id), estado: 'cancelado' };
}

// ---------------- Localização (GPS) ----------------
const DENTRO_DO_BRASIL = { lat: [-34, 6], lng: [-74, -34] };
const RAIO_CHEGADA_KM = 5; // perto do destino: só SUGERE confirmar, nunca conclui sozinho
const PONTO_ANTIGO_SEG = 600; // sem sinal há mais de 10 min: avisa que a posição está desatualizada
const MAX_PONTOS = 300;

function kmEntre([lat1, lng1], [lat2, lng2]) {
  const rad = (g) => (g * Math.PI) / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** O motorista manda a posição. Só vale com a operação em andamento e com o compartilhamento autorizado ao iniciar. */
export async function enviarLocalizacao(usuario, id, { lat, lng, precisaoM = null }) {
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, ['prestador', 'motorista'], 'Só quem presta o serviço envia a localização.');
  if (op.estado !== 'em_andamento' || !op.compartilha_gps) throw new ErroApp(409, 'A localização só é enviada durante o transporte, e se você autorizou ao iniciar.', 'gps_inativo');
  const la = Number(lat); const ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln) || la < DENTRO_DO_BRASIL.lat[0] || la > DENTRO_DO_BRASIL.lat[1] || ln < DENTRO_DO_BRASIL.lng[0] || ln > DENTRO_DO_BRASIL.lng[1]) {
    throw new ErroApp(400, 'Localização inválida.', 'localizacao');
  }
  const ultimo = (await consulta('SELECT criado_em FROM operacao_localizacoes WHERE operacao_id = $1 ORDER BY id DESC LIMIT 1', [id])).rows[0];
  if (ultimo && Date.now() - new Date(ultimo.criado_em).getTime() < 10000) return { ignorado: true }; // no máximo um ponto a cada 10 segundos
  const precisao = Number.isFinite(Number(precisaoM)) ? Math.min(Math.max(Math.round(Number(precisaoM)), 0), 100000) : null;
  await consulta('INSERT INTO operacao_localizacoes (operacao_id, lat, lng, precisao_m) VALUES ($1, $2, $3, $4)', [id, la, ln, precisao]);
  await consulta('DELETE FROM operacao_localizacoes WHERE operacao_id = $1 AND id NOT IN (SELECT id FROM operacao_localizacoes WHERE operacao_id = $1 ORDER BY id DESC LIMIT $2)', [id, MAX_PONTOS]);
  return { ok: true };
}

/** A posição mais recente. Quem acompanha (contratante) precisa do Plano Básico; o motorista não é limitado. */
export async function verLocalizacao(usuario, id) {
  const { op, papel } = await daPessoa(usuario, id);
  if (papel === 'contratante' && !PLANOS[await planoDo(usuario)].gps) {
    throw new ErroApp(403, 'Acompanhar a carga pelo GPS é liberado a partir do Plano Básico.', 'plano_gps');
  }
  if (!op.compartilha_gps) return { ativa: false, motivo: 'nao_compartilha' };
  if (!['em_andamento', 'aguardando_confirmacao'].includes(op.estado)) return { ativa: false, motivo: op.estado === 'contratado' ? 'nao_iniciado' : 'encerrado' };
  const p = (await consulta('SELECT lat, lng, precisao_m, criado_em FROM operacao_localizacoes WHERE operacao_id = $1 ORDER BY id DESC LIMIT 1', [id])).rows[0];
  if (!p) { // ainda sem posição: o mapa já mostra o trajeto combinado, para a tela não ficar vazia
    const d = op.destino_cidade ? coordenadas(op.destino_cidade, op.destino_uf) : null;
    const o = op.origem_cidade ? coordenadas(op.origem_cidade, op.origem_uf) : null;
    const t = d && o ? await rotaPorEstrada(o, d) : null;
    return {
      ativa: true, ultima: null, motivo: 'sem_sinal',
      origem: o ? { lat: o[0], lng: o[1], nome: `${op.origem_cidade} - ${op.origem_uf}` } : null,
      destino: d ? { lat: d[0], lng: d[1], nome: `${op.destino_cidade} - ${op.destino_uf}` } : null,
      trajeto: t ? { km: t.km, minutos: t.minutos, pontos: t.pontos } : null,
    };
  }
  const idade = Math.round((Date.now() - new Date(p.criado_em).getTime()) / 1000);
  const destino = op.destino_cidade ? coordenadas(op.destino_cidade, op.destino_uf) : null;
  const origem = op.origem_cidade ? coordenadas(op.origem_cidade, op.origem_uf) : null;
  const falta = destino ? Math.round(kmEntre([p.lat, p.lng], destino)) : null;
  // Mapa real: trajeto por estrada (origem → destino) e o que falta desde a posição atual. Sem serviço de rotas, o app usa a linha reta.
  const [trajeto, restante] = destino ? await Promise.all([origem ? rotaPorEstrada(origem, destino) : null, rotaPorEstrada([p.lat, p.lng], destino)]) : [null, null];
  return {
    ativa: true, ultima: { lat: p.lat, lng: p.lng, precisaoM: p.precisao_m, em: p.criado_em }, idadeSegundos: idade, desatualizada: idade > PONTO_ANTIGO_SEG,
    faltamKm: falta, pertoDoDestino: falta != null && falta <= RAIO_CHEGADA_KM,
    origem: origem ? { lat: origem[0], lng: origem[1], nome: `${op.origem_cidade} - ${op.origem_uf}` } : null,
    destino: destino ? { lat: destino[0], lng: destino[1], nome: `${op.destino_cidade} - ${op.destino_uf}` } : null,
    trajeto: trajeto ? { km: trajeto.km, minutos: trajeto.minutos, pontos: trajeto.pontos } : null,
    faltamPorEstradaKm: restante?.km ?? null, chegadaEmMinutos: restante?.minutos ?? null,
    pertoDoDestinoPorEstrada: restante ? restante.km <= RAIO_CHEGADA_KM : undefined,
  };
}

// ---------------- Avaliações ----------------
const textoDaAvaliacao = (comentario) => {
  const t = String(comentario ?? '').trim().replace(/\s+/g, ' ');
  if (t.length > 500) throw new ErroApp(400, 'O comentário pode ter no máximo 500 letras.', 'comentario');
  if (t && temPalavraProibida(t)) throw new ErroApp(400, 'O comentário tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');
  exigirSemContatoNoTexto(t);
  return t || null;
};

/**
 * Avaliação ligada a uma operação CONCLUÍDA (nada de avaliação livre). Os dois lados se avaliam, uma vez cada.
 * Contratante → prestador entra na reputação do anúncio; prestador → contratante fica guardada na reputação de quem pede.
 */
export async function avaliarOperacao(usuario, id, { nota, comentario = '' }) {
  const n = Number(nota);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new ErroApp(400, 'Escolha de 1 a 5 estrelas.', 'nota');
  const texto = textoDaAvaliacao(comentario);
  const { op, papel } = await daPessoa(usuario, id);
  soPapel(papel, ['prestador', 'contratante'], 'Quem avalia é quem contratou ou a empresa que prestou o serviço.');
  if (op.estado !== 'concluido') throw new ErroApp(400, 'Dá para avaliar depois que o negócio for concluído e confirmado.', 'nao_concluido');
  const r = papel === 'contratante'
    ? await consulta(`INSERT INTO avaliacoes (orcamento_id, operacao_id, fornecedor_id, contratante_id, nota, comentario) VALUES ($1, $2, $3, $4, $5, $6)
                      ON CONFLICT DO NOTHING RETURNING id`, [op.orcamento_id, op.id, op.prestador_id, usuario.id, n, texto])
    : await consulta(`INSERT INTO avaliacoes_contratantes (operacao_id, avaliador_id, avaliado_id, nota, comentario) VALUES ($1, $2, $3, $4, $5)
                      ON CONFLICT (operacao_id) DO NOTHING RETURNING id`, [op.id, usuario.id, op.contratante_id, n, texto]);
  if (!r.rowCount) throw new ErroApp(409, 'Você já avaliou este negócio. Obrigado!', 'ja_avaliado');
  return { id: Number(r.rows[0].id), nota: n };
}

/** Nota média de quem faz pedidos, vinda das avaliações dos prestadores. */
export async function reputacaoDeContratantes(ids) {
  if (!ids.length) return new Map();
  const r = await consulta('SELECT avaliado_id, ROUND(AVG(nota)::numeric, 1) AS media, COUNT(*)::int AS total FROM avaliacoes_contratantes WHERE avaliado_id = ANY($1) GROUP BY avaliado_id', [ids]);
  return new Map(r.rows.map((x) => [String(x.avaliado_id), { media: Number(x.media), total: x.total }]));
}

// ---------------- Operação nascida de uma carga aberta ----------------
/** Quem publicou a carga aceitou o interesse do motorista: nasce a operação e a agenda do veículo é ocupada. */
export async function criarOperacaoDeCarga(db, { carga, interesse, conversaId }) {
  const titulo = `Carga de ${(CARGAS[carga.carga]?.nome ?? carga.carga).toLowerCase()}: ${carga.origem_cidade} para ${carga.destino_cidade}`;
  const { rows } = await db.query(
    `INSERT INTO operacoes (pedido_carga_id, conversa_id, contratante_id, prestador_id, veiculo_id, titulo, origem_cidade, origem_uf, destino_cidade, destino_uf,
                            carga, data_servico, data_fim, valor_centavos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [carga.id, conversaId, carga.contratante_id, interesse.transportador_id, interesse.veiculo_id, titulo, carga.origem_cidade, carga.origem_uf,
      carga.destino_cidade, carga.destino_uf, carga.carga, carga.data_desejada, carga.data_fim, interesse.valor_centavos]);
  const id = Number(rows[0].id);
  const dias = diasDoPeriodo(carga.data_desejada, carga.data_fim);
  if (interesse.veiculo_id && dias.length) {
    const atuais = (await db.query('SELECT indisponiveis FROM veiculos WHERE id = $1', [interesse.veiculo_id])).rows[0]?.indisponiveis ?? [];
    await db.query(
      `UPDATE veiculos SET indisponiveis = ARRAY(SELECT DISTINCT d FROM unnest(indisponiveis || $2::text[]) AS d ORDER BY d), atualizado_em = NOW() WHERE id = $1`,
      [interesse.veiculo_id, dias]);
    await db.query('UPDATE operacoes SET dias_bloqueados = $2 WHERE id = $1', [id, dias.filter((d) => !atuais.includes(d))]);
  }
  if (interesse.veiculo_id) await db.query('UPDATE operacoes SET motorista_id = (SELECT motorista_id FROM veiculos WHERE id = $2) WHERE id = $1', [id, interesse.veiculo_id]);
  return id;
}
