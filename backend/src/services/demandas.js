// "Preciso de...": quem precisa de uma máquina, implemento ou serviço publica o pedido; quem tem responde com um valor.
// Aceitar a resposta fecha o negócio (cria o pedido de orçamento já fechado e a operação), como nos outros caminhos.
import { exigirPerfil } from '../lib/perfil.js';
import { consulta, transacao } from '../db.js';
import { ErroApp, conferirValorVisto } from '../lib/erros.js';
import { cidadeExiste, normalizarTexto } from '../lib/validacao.js';
import { coordenadas, distanciaKm } from '../lib/distancia.js';
import { agoraLocal, diferencaDias, formatarDataBR } from '../lib/datas.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { exigirSemContatoNoTexto } from '../lib/contato.js';
import { interpretarBusca, casarTexto } from '../lib/busca.js';
import { exigirVaga } from './limites.js';
import { haBloqueio, idsBloqueados } from './moderacao.js';
import { primeiroNome } from './assinaturas.js';
import { enviarPush } from './mensagens/push.js';
import { garantirConversa, avisoDoSistema, exigirSemContatoPrivado } from './chat.js';
import { criarOperacao, exigirAgendaLivre } from './operacoes.js';

export const CATEGORIAS_DEMANDA = { maquinas: 'Máquinas', implementos: 'Implementos', servicos: 'Serviços' };
const UNIDADES = { hectare: 'hectares', hora: 'horas', dia: 'dias', servico: 'serviço' };
const DATA = /^\d{4}-\d{2}-\d{2}$/;
/** Palavras que não dizem o QUE a pessoa precisa (números e unidades): ficam de fora da comparação. */
const SEM_ASSUNTO = new Set(['hectare', 'hectares', 'hora', 'horas', 'dia', 'dias', 'semana', 'mes', 'urgente', 'preciso', 'procuro']);
/** O anúncio fala do mesmo assunto do pedido? Basta UMA palavra importante em comum (o pedido costuma ter detalhes que o anúncio não repete). */
export function mesmoAssunto(textoDoAnuncio, tituloDoPedido) {
  const grupos = interpretarBusca(tituloDoPedido).grupos.filter((g) => !/^\d+$/.test(g[0]) && !SEM_ASSUNTO.has(g[0]));
  if (!grupos.length) return true;
  const texto = normalizarTexto(textoDoAnuncio);
  return grupos.some((g) => casarTexto(texto, [g]).casa);
}
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const situacao = (d, hoje) => (d.status !== 'aberta' ? d.status : d.expira_em < hoje ? 'expirada' : 'aberta');

function paraTela(d, hoje, extra = {}) {
  return {
    id: Number(d.id), categoria: d.categoria, categoriaNome: CATEGORIAS_DEMANDA[d.categoria], titulo: d.titulo, descricao: d.descricao,
    local: `${d.cidade} - ${d.uf}`, quantidade: d.quantidade, unidade: d.unidade, quantidadeTexto: d.quantidade ? `${d.quantidade.toLocaleString('pt-BR')} ${UNIDADES[d.unidade]}` : null,
    dataDesejada: d.data_desejada, dataFim: d.data_fim, situacao: situacao(d, hoje), ...extra,
  };
}

/** Publica o pedido. Conta como "pedido ativo" no limite do plano Gratuito. */
export async function publicarDemanda(usuario, { categoria, titulo, descricao = '', quantidade = null, unidade = null, dataDesejada, dataFim = null, cidade, uf }) {
  exigirPerfil(usuario, 'precisa');
  if (!CATEGORIAS_DEMANDA[categoria]) throw new ErroApp(400, 'Escolha se precisa de máquina, implemento ou serviço.', 'categoria');
  const t = String(titulo ?? '').trim().replace(/\s+/g, ' ');
  if (t.length < 5) throw new ErroApp(400, 'Diga o que você precisa, com pelo menos 5 letras. Ex.: "Colheitadeira para 200 hectares de soja".', 'titulo');
  if (t.length > 80) throw new ErroApp(400, 'O título pode ter no máximo 80 letras.', 'titulo');
  const d = String(descricao ?? '').trim();
  if (d.length > 500) throw new ErroApp(400, 'A descrição pode ter no máximo 500 letras.', 'descricao');
  if (temPalavraProibida(`${t} ${d}`)) throw new ErroApp(400, 'O texto tem palavras que não são permitidas. Revise, por favor.', 'palavra_proibida');
  exigirSemContatoNoTexto(t, d);
  const lugar = { cidade: cidade ?? usuario.cidade, uf: uf ?? usuario.uf };
  if (!cidadeExiste(lugar.cidade, lugar.uf)) throw new ErroApp(400, 'Escolha a cidade na lista.', 'cidade');
  let q = null; let un = null;
  if (quantidade !== null && quantidade !== undefined && quantidade !== '') {
    q = Number(quantidade); un = unidade;
    if (!Number.isInteger(q) || q <= 0 || q > 1000000) throw new ErroApp(400, 'Confira a quantidade.', 'quantidade');
    if (!UNIDADES[un]) throw new ErroApp(400, 'Escolha hectares, horas, dias ou serviço.', 'unidade');
  }
  const hoje = agoraLocal(usuario.fuso).data;
  if (!DATA.test(dataDesejada ?? '')) throw new ErroApp(400, 'Escolha para quando você precisa.', 'data');
  if (dataDesejada < hoje) throw new ErroApp(400, 'Escolha uma data de hoje em diante.', 'data');
  if (dataFim && (!DATA.test(dataFim) || dataFim < dataDesejada)) throw new ErroApp(400, 'A data final precisa ser depois da inicial.', 'data_fim');
  if (dataFim && diferencaDias(dataDesejada, dataFim) > 120) throw new ErroApp(400, 'O período pode ter no máximo 120 dias.', 'data_fim');
  const demanda = await transacao(async (db) => {
    await exigirVaga(usuario, 'pedidosAtivos', db);
    const { rows } = await db.query(
      `INSERT INTO demandas (contratante_id, categoria, titulo, descricao, cidade, uf, quantidade, unidade, data_desejada, data_fim, expira_em)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [usuario.id, categoria, t, d, lugar.cidade, lugar.uf, q, un, dataDesejada, dataFim || null, dataFim || dataDesejada]);
    return rows[0];
  });
  avisarFornecedores(usuario, demanda).catch((e) => console.warn('[Demandas] aviso falhou:', e.message));
  return paraTela(demanda, hoje);
}

/** Push para quem tem anúncio ativo da mesma categoria que atende a cidade do pedido (e parece falar do mesmo assunto). */
export async function avisarFornecedores(dono, d) {
  const { rows } = await consulta(
    `SELECT a.id, a.fornecedor_id, a.titulo, a.descricao, a.caracteristicas, a.cidade, a.uf, a.raio_km FROM anuncios a JOIN usuarios u ON u.id = a.fornecedor_id
     WHERE a.status = 'ativo' AND NOT a.em_analise AND u.suspenso_em IS NULL AND a.categoria = $1 AND a.fornecedor_id <> $2 LIMIT 500`, [d.categoria, dono.id]);
  const bloqueados = new Set(await idsBloqueados(dono.id));
  const avisados = new Set();
  for (const a of rows) {
    if (avisados.has(String(a.fornecedor_id)) || bloqueados.has(String(a.fornecedor_id)) || avisados.size >= 200) continue;
    const km = distanciaKm(a.cidade, a.uf, d.cidade, d.uf);
    if (km == null || km > a.raio_km) continue; // o anunciante atende essa cidade?
    if (!mesmoAssunto(`${a.titulo} ${a.descricao} ${(a.caracteristicas ?? []).join(' ')}`, d.titulo)) continue; // fala do mesmo assunto?
    avisados.add(String(a.fornecedor_id));
    await enviarPush(a.fornecedor_id, { titulo: 'Alguém precisa do que você oferece', corpo: `${d.titulo} em ${d.cidade}, ${formatarDataBR(d.data_desejada, false)}. Toque para responder.`, dados: { tipo: 'demanda', demandaId: Number(d.id) } });
  }
  return { avisados: avisados.size };
}

export async function minhasDemandas(usuario) {
  const hoje = agoraLocal(usuario.fuso).data;
  const { rows } = await consulta(
    `SELECT d.*, (SELECT COUNT(*)::int FROM propostas_demanda p WHERE p.demanda_id = d.id AND p.status = 'enviada') AS propostas
     FROM demandas d WHERE d.contratante_id = $1 AND d.criado_em > NOW() - INTERVAL '90 days' ORDER BY d.criado_em DESC LIMIT 50`, [usuario.id]);
  return rows.map((d) => paraTela(d, hoje, { propostas: d.propostas }));
}

async function doDono(usuario, id, db = { query: consulta }) {
  const d = (await db.query('SELECT * FROM demandas WHERE id = $1', [id])).rows[0];
  if (!d || String(d.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Pedido não encontrado.', 'demanda_inexistente');
  return d;
}

export async function cancelarDemanda(usuario, id) {
  const d = await doDono(usuario, id);
  if (d.status !== 'aberta') throw new ErroApp(409, 'Este pedido já foi encerrado.', 'demanda_encerrada');
  await transacao(async (db) => {
    await db.query(`UPDATE demandas SET status = 'cancelada' WHERE id = $1`, [id]);
    await db.query(`UPDATE propostas_demanda SET status = 'recusada' WHERE demanda_id = $1 AND status = 'enviada'`, [id]);
  });
  return { id: Number(id), situacao: 'cancelada' };
}

/** Oportunidades para quem oferece: pedidos abertos perto dos anúncios dele (ou da cidade dele), da mesma categoria. */
export async function oportunidades(usuario, { raio = 150 } = {}) {
  const hoje = agoraLocal(usuario.fuso).data;
  const meus = (await consulta(`SELECT id, categoria, titulo, cidade, uf, raio_km FROM anuncios WHERE fornecedor_id = $1 AND status = 'ativo'`, [usuario.id])).rows;
  if (!meus.length) return { itens: [], semAnuncios: true };
  const categorias = [...new Set(meus.map((a) => a.categoria))].filter((c) => CATEGORIAS_DEMANDA[c]);
  if (!categorias.length) return { itens: [], semAnuncios: false };
  const { rows } = await consulta(
    `SELECT d.*, u.nome, (SELECT status FROM propostas_demanda p WHERE p.demanda_id = d.id AND p.fornecedor_id = $1) AS minha_proposta
     FROM demandas d JOIN usuarios u ON u.id = d.contratante_id
     WHERE d.status = 'aberta' AND d.expira_em >= $2 AND d.categoria = ANY($3) AND d.contratante_id <> $1 AND u.suspenso_em IS NULL ORDER BY d.criado_em DESC LIMIT 200`, [usuario.id, hoje, categorias]);
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const raioKm = Math.min(Math.max(Number(raio) || 150, 10), 1000);
  const itens = [];
  for (const d of rows) {
    if (bloqueados.has(String(d.contratante_id))) continue;
    // Qual anúncio meu serve? Mesma categoria, atende essa cidade e fala do assunto.
    const serve = meus.filter((a) => a.categoria === d.categoria).filter((a) => {
      const km = distanciaKm(a.cidade, a.uf, d.cidade, d.uf);
      return km != null && km <= Math.max(a.raio_km, raioKm) && mesmoAssunto(a.titulo, d.titulo);
    });
    if (!serve.length) continue;
    const km = Math.min(...serve.map((a) => distanciaKm(a.cidade, a.uf, d.cidade, d.uf)));
    itens.push(paraTela(d, hoje, { contratante: primeiroNome(d.nome), distanciaKm: km, minhaProposta: d.minha_proposta ?? null, meusAnuncios: serve.map((a) => ({ id: Number(a.id), titulo: a.titulo })) }));
  }
  itens.sort((a, b) => a.distanciaKm - b.distanciaKm);
  return { itens: itens.slice(0, 40) };
}

/** Quem oferece responde com um valor, apontando para um anúncio dele. */
export async function responderDemanda(usuario, demandaId, { anuncioId, valorCentavos, mensagem = '' }) {
  exigirPerfil(usuario, 'oferece');
  const valor = Number(valorCentavos);
  if (!Number.isInteger(valor) || valor <= 0 || valor > 100000000) throw new ErroApp(400, 'Confira o valor.', 'valor');
  const m = String(mensagem ?? '').trim().replace(/\s+/g, ' ').slice(0, 300);
  if (m && temPalavraProibida(m)) throw new ErroApp(400, 'A mensagem tem palavras que não são permitidas.', 'palavra_proibida');
  const hoje = agoraLocal(usuario.fuso).data;
  const d = (await consulta('SELECT * FROM demandas WHERE id = $1', [demandaId])).rows[0];
  if (!d || situacao(d, hoje) !== 'aberta') throw new ErroApp(404, 'Este pedido não está mais aberto.', 'demanda_inexistente');
  if (String(d.contratante_id) === String(usuario.id)) throw new ErroApp(400, 'Este pedido é seu.', 'propria_demanda');
  if (await haBloqueio(usuario.id, d.contratante_id)) throw new ErroApp(403, 'Não é possível responder a este pedido.', 'bloqueado');
  await exigirSemContatoPrivado(usuario, d.contratante_id, m);
  const a = (await consulta(`SELECT * FROM anuncios WHERE id = $1 AND fornecedor_id = $2 AND status = 'ativo'`, [anuncioId, usuario.id])).rows[0];
  if (!a) throw new ErroApp(400, 'Escolha um anúncio seu que esteja no ar.', 'anuncio');
  if (a.categoria !== d.categoria) throw new ErroApp(400, `Este pedido é de ${CATEGORIAS_DEMANDA[d.categoria].toLowerCase()}; escolha um anúncio dessa categoria.`, 'anuncio_categoria');
  const ja = (await consulta('SELECT status FROM propostas_demanda WHERE demanda_id = $1 AND fornecedor_id = $2', [demandaId, usuario.id])).rows[0];
  if (ja && ja.status !== 'enviada') throw new ErroApp(409, 'Você já respondeu a este pedido e a resposta foi dada.', 'proposta_encerrada');
  const { rows } = await consulta(
    `INSERT INTO propostas_demanda (demanda_id, fornecedor_id, anuncio_id, valor_centavos, mensagem) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (demanda_id, fornecedor_id) DO UPDATE SET anuncio_id = EXCLUDED.anuncio_id, valor_centavos = EXCLUDED.valor_centavos, mensagem = EXCLUDED.mensagem RETURNING id`,
    [demandaId, usuario.id, a.id, valor, m]);
  await enviarPush(d.contratante_id, { titulo: 'Resposta ao seu pedido', corpo: `${primeiroNome(usuario.nome)} responde "${d.titulo}" por ${reais(valor)}.`, dados: { tipo: 'demanda_resposta', demandaId: Number(d.id) } });
  return { id: Number(rows[0].id), atualizada: Boolean(ja) };
}

export async function propostasDaDemanda(usuario, demandaId) {
  await doDono(usuario, demandaId);
  const { rows } = await consulta(
    `SELECT p.*, u.nome, u.profissao, a.titulo AS anuncio_titulo, a.cidade, a.uf,
            (SELECT ROUND(AVG(nota)::numeric, 1) FROM avaliacoes av WHERE av.fornecedor_id = p.fornecedor_id) AS nota,
            (SELECT COUNT(*)::int FROM avaliacoes av WHERE av.fornecedor_id = p.fornecedor_id) AS avaliacoes
     FROM propostas_demanda p JOIN usuarios u ON u.id = p.fornecedor_id JOIN anuncios a ON a.id = p.anuncio_id WHERE p.demanda_id = $1 ORDER BY p.criado_em DESC`, [demandaId]);
  return rows.map((p) => ({
    id: Number(p.id), status: p.status, valorCentavos: p.valor_centavos, valor: reais(p.valor_centavos), mensagem: p.mensagem,
    fornecedor: { id: Number(p.fornecedor_id), nome: p.nome, profissao: p.profissao ?? null, nota: p.nota == null ? null : Number(p.nota), avaliacoes: p.avaliacoes },
    anuncio: { id: Number(p.anuncio_id), titulo: p.anuncio_titulo, local: `${p.cidade} - ${p.uf}` },
  }));
}

/** Aceitar: fecha o pedido, recusa as outras respostas, cria o orçamento já fechado e a operação (tudo ou nada). */
export async function aceitarProposta(usuario, propostaId, valorVisto) {
  const r = await transacao(async (db) => {
    const p0 = (await db.query('SELECT demanda_id FROM propostas_demanda WHERE id = $1', [propostaId])).rows[0];
    if (!p0) throw new ErroApp(404, 'Resposta não encontrada.', 'proposta_inexistente');
    const d = (await db.query('SELECT * FROM demandas WHERE id = $1 FOR UPDATE', [p0.demanda_id])).rows[0];
    if (!d || String(d.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Resposta não encontrada.', 'proposta_inexistente');
    if (d.status !== 'aberta') throw new ErroApp(409, 'Este pedido já foi encerrado.', 'demanda_encerrada');
    if (d.expira_em < agoraLocal(usuario.fuso).data) throw new ErroApp(409, 'A data deste pedido já passou. Publique um novo.', 'demanda_expirada');
    // Lê a resposta já trancada: o valor usado daqui para frente é o atual.
    const p = (await db.query('SELECT * FROM propostas_demanda WHERE id = $1 FOR UPDATE', [propostaId])).rows[0];
    if (p.status !== 'enviada') throw new ErroApp(409, 'Esta resposta já foi tratada.', 'proposta_encerrada');
    conferirValorVisto(valorVisto, p.valor_centavos);
    const a = (await db.query('SELECT * FROM anuncios WHERE id = $1', [p.anuncio_id])).rows[0];
    if (!a || a.status !== 'ativo') throw new ErroApp(409, 'O anúncio dessa resposta saiu do ar.', 'anuncio_inexistente');
    const { rows } = await db.query(
      `INSERT INTO orcamentos (anuncio_id, contratante_id, fornecedor_id, mensagem, data_desejada, data_fim, status, proposta_centavos, proposta_mensagem, proposta_em, demanda_id)
       VALUES ($1,$2,$3,$4,$5,$6,'enviado',$7,$8,NOW(),$9) RETURNING id`,
      [a.id, usuario.id, p.fornecedor_id, d.titulo.slice(0, 300), d.data_desejada, d.data_fim, p.valor_centavos, p.mensagem || null, d.id]);
    const orcId = rows[0].id;
    await exigirAgendaLivre(db, { veiculo_id: null, data_desejada: d.data_desejada, data_fim: d.data_fim });
    await db.query(`UPDATE orcamentos SET status = 'fechado' WHERE id = $1`, [orcId]);
    const operacaoId = await criarOperacao(db, orcId);
    await db.query(`UPDATE propostas_demanda SET status = 'aceita' WHERE id = $1`, [propostaId]);
    await db.query(`UPDATE propostas_demanda SET status = 'recusada' WHERE demanda_id = $1 AND id <> $2 AND status = 'enviada'`, [d.id, propostaId]);
    await db.query(`UPDATE demandas SET status = 'atendida' WHERE id = $1`, [d.id]);
    const conversa = await garantirConversa({ anuncioId: a.id, titulo: a.titulo, contratanteId: usuario.id, fornecedorId: p.fornecedor_id, orcamentoId: orcId }, db);
    return { operacaoId, conversaId: conversa.id, fornecedorId: p.fornecedor_id, titulo: d.titulo };
  });
  await avisoDoSistema({ conversaId: r.conversaId, corpo: `${primeiroNome(usuario.nome)} aceitou a sua resposta a "${r.titulo}". Negócio fechado!`,
    notificar: { usuarioId: r.fornecedorId, titulo: 'Resposta aceita', corpo: `${primeiroNome(usuario.nome)} aceitou. Veja em Meus negócios.` } }).catch(() => {});
  return { operacaoId: r.operacaoId, conversaId: Number(r.conversaId) };
}

export async function recusarProposta(usuario, propostaId) {
  const p = (await consulta(`SELECT p.* FROM propostas_demanda p JOIN demandas d ON d.id = p.demanda_id WHERE p.id = $1 AND d.contratante_id = $2`, [propostaId, usuario.id])).rows[0];
  if (!p) throw new ErroApp(404, 'Resposta não encontrada.', 'proposta_inexistente');
  if (p.status !== 'enviada') throw new ErroApp(409, 'Esta resposta já foi tratada.', 'proposta_encerrada');
  await consulta(`UPDATE propostas_demanda SET status = 'recusada' WHERE id = $1`, [propostaId]);
  return { id: Number(propostaId), status: 'recusada' };
}

export async function minhasRespostas(usuario) {
  const { rows } = await consulta(
    `SELECT p.*, d.titulo, d.cidade, d.uf, d.data_desejada FROM propostas_demanda p JOIN demandas d ON d.id = p.demanda_id WHERE p.fornecedor_id = $1 ORDER BY p.criado_em DESC LIMIT 50`, [usuario.id]);
  return rows.map((p) => ({ id: Number(p.id), demandaId: Number(p.demanda_id), titulo: p.titulo, local: `${p.cidade} - ${p.uf}`, dataDesejada: p.data_desejada, valor: reais(p.valor_centavos), status: p.status }));
}
