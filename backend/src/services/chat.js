// Chat interno: conversas e mensagens guardadas no servidor, vistas só pelos dois participantes.
import { consulta, transacao } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { analisarContato, analisarSequencia, TEXTO_DO_BLOQUEIO, TEXTO_CONTATO_NO_TEXTO } from '../lib/contato.js';
import { podeVerWhatsApp } from '../lib/planos.js';
import { regras } from './regras.js';
import { lerImagem } from '../lib/imagem.js';
import { planoDo, primeiroNome } from './assinaturas.js';
import { haBloqueio } from './moderacao.js';
import { enviarPush } from './mensagens/push.js';

/** Contato fora do app só é livre quando os DOIS já têm o WhatsApp liberado pelo plano (Básico ou acima). */
async function contatoLivre(usuario, outro) {
  return podeVerWhatsApp(await planoDo(usuario)) && podeVerWhatsApp(await planoDo(outro));
}

/** Mesma regra do chat para mensagens escritas em pedido de orçamento, proposta e resposta a pedido (só a outra pessoa lê). */
export async function exigirSemContatoPrivado(usuario, outroId, texto) {
  if (!texto) return;
  const r = analisarContato(texto);
  if (!r.bloqueado) return;
  const outro = (await consulta('SELECT * FROM usuarios WHERE id = $1', [outroId])).rows[0];
  if (outro && await contatoLivre(usuario, outro)) return;
  throw new ErroApp(400, TEXTO_CONTATO_NO_TEXTO, 'contato_no_texto', { motivo: r.motivo });
}

// Quem insiste em passar contato: depois de TENTATIVAS_PARA_PAUSAR tentativas barradas em ATE_HORAS horas, o chat fica pausado só para ela até as tentativas antigas saírem da conta.
const TENTATIVAS_PARA_PAUSAR = 5;
const PAUSA_HORAS = 6;
const MAX_POR_MINUTO = 20; // trava simples contra spam de mensagens

/** Participante da conversa ou erro 404 (quem não participa não descobre nem que ela existe). */
async function daPessoa(usuario, conversaId) {
  const c = (await consulta('SELECT * FROM conversas WHERE id = $1', [conversaId])).rows[0];
  if (!c || (String(c.contratante_id) !== String(usuario.id) && String(c.fornecedor_id) !== String(usuario.id))) {
    throw new ErroApp(404, 'Conversa não encontrada.', 'conversa_inexistente');
  }
  return c;
}
const outroDe = (c, usuario) => (String(c.contratante_id) === String(usuario.id) ? c.fornecedor_id : c.contratante_id);

/**
 * Abre (ou reaproveita) a conversa. Quem pede é o contratante, pelo anúncio; ou qualquer lado, pelo pedido de orçamento.
 */
export async function abrirConversa(usuario, { anuncioId, orcamentoId }) {
  let anuncio; let contratanteId; let orcId = null;
  if (orcamentoId) {
    const o = (await consulta('SELECT * FROM orcamentos WHERE id = $1', [orcamentoId])).rows[0];
    if (!o || (String(o.contratante_id) !== String(usuario.id) && String(o.fornecedor_id) !== String(usuario.id))) throw new ErroApp(404, 'Pedido não encontrado.', 'orcamento_inexistente');
    anuncio = (await consulta('SELECT id, titulo, fornecedor_id FROM anuncios WHERE id = $1', [o.anuncio_id])).rows[0];
    contratanteId = o.contratante_id; orcId = o.id;
  } else {
    anuncio = (await consulta(`SELECT id, titulo, fornecedor_id FROM anuncios WHERE id = $1 AND status = 'ativo'`, [anuncioId])).rows[0];
    if (!anuncio) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
    if (String(anuncio.fornecedor_id) === String(usuario.id)) throw new ErroApp(400, 'Este anúncio é seu.', 'proprio_anuncio');
    contratanteId = usuario.id;
  }
  if (!anuncio) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (await haBloqueio(contratanteId, anuncio.fornecedor_id)) throw new ErroApp(403, 'Não é possível conversar com esta pessoa.', 'bloqueado');
  const c = await garantirConversa({ anuncioId: anuncio.id, titulo: anuncio.titulo, contratanteId, fornecedorId: anuncio.fornecedor_id, orcamentoId: orcId });
  return { id: Number(c.id) };
}

/** Cria a conversa se ainda não existir e liga o pedido mais recente a ela. */
export async function garantirConversa({ anuncioId, titulo, contratanteId, fornecedorId, orcamentoId = null }, db = { query: consulta }) {
  const { rows } = await db.query(
    `INSERT INTO conversas (anuncio_id, orcamento_id, contratante_id, fornecedor_id, titulo) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (anuncio_id, contratante_id) WHERE anuncio_id IS NOT NULL
     DO UPDATE SET orcamento_id = COALESCE(EXCLUDED.orcamento_id, conversas.orcamento_id) RETURNING *`,
    [anuncioId, orcamentoId, contratanteId, fornecedorId, titulo]);
  return rows[0];
}

/** Aviso do sistema dentro da conversa (pedido enviado, proposta, negócio fechado) e notificação no app para a outra pessoa. */
export async function avisoDoSistema({ conversaId, corpo, notificar = null }, db = { query: consulta }) {
  await db.query(`INSERT INTO chat_mensagens (conversa_id, autor_id, tipo, corpo) VALUES ($1, NULL, 'sistema', $2)`, [conversaId, corpo]);
  await db.query('UPDATE conversas SET ultima_em = NOW() WHERE id = $1', [conversaId]);
  if (notificar) await enviarPush(notificar.usuarioId, { titulo: notificar.titulo, corpo: notificar.corpo, dados: { tipo: 'chat', conversaId: Number(conversaId) } });
}

/** Mesma coisa a partir do pedido: acha ou cria a conversa dele e posta o aviso. Nunca derruba a ação principal. */
export async function avisarNoPedido(orcamentoId, { corpo, paraContratante, titulo }) {
  try {
    const o = (await consulta('SELECT o.*, a.titulo AS anuncio_titulo FROM orcamentos o JOIN anuncios a ON a.id = o.anuncio_id WHERE o.id = $1', [orcamentoId])).rows[0];
    if (!o) return;
    const c = await garantirConversa({ anuncioId: o.anuncio_id, titulo: o.anuncio_titulo, contratanteId: o.contratante_id, fornecedorId: o.fornecedor_id, orcamentoId: o.id });
    await avisoDoSistema({
      conversaId: c.id, corpo,
      notificar: { usuarioId: paraContratante ? o.contratante_id : o.fornecedor_id, titulo, corpo },
    });
  } catch (e) { console.warn('[Chat] aviso do pedido falhou:', e.message); }
}

/** Conversa entre quem publicou uma carga aberta e o motorista interessado. */
export async function garantirConversaDaCarga({ cargaId, titulo, contratanteId, transportadorId }, db = { query: consulta }) {
  const { rows } = await db.query(
    `INSERT INTO conversas (anuncio_id, pedido_carga_id, contratante_id, fornecedor_id, titulo) VALUES (NULL, $1, $2, $3, $4)
     ON CONFLICT (pedido_carga_id, fornecedor_id) WHERE pedido_carga_id IS NOT NULL DO UPDATE SET titulo = EXCLUDED.titulo RETURNING *`,
    [cargaId, contratanteId, transportadorId, titulo]);
  return rows[0];
}

/** Aviso do sistema na conversa da operação (vinda de um pedido de orçamento ou de uma carga aceita). */
export async function avisarNaOperacao(op, { corpo, paraContratante, titulo }) {
  if (op.orcamento_id) return avisarNoPedido(op.orcamento_id, { corpo, paraContratante, titulo });
  if (!op.conversa_id) return undefined;
  try {
    await avisoDoSistema({ conversaId: op.conversa_id, corpo, notificar: { usuarioId: paraContratante ? op.contratante_id : op.prestador_id, titulo, corpo } });
  } catch (e) { console.warn('[Chat] aviso da operação falhou:', e.message); }
  return undefined;
}

export async function listarConversas(usuario) {
  const { rows } = await consulta(
    `SELECT c.*, COALESCE(uc.nome_empresa, uc.nome) AS contratante_nome, COALESCE(uf.nome_empresa, uf.nome) AS fornecedor_nome,
            (SELECT corpo FROM chat_mensagens m WHERE m.conversa_id = c.id ORDER BY m.id DESC LIMIT 1) AS previa,
            (SELECT COUNT(*)::int FROM chat_mensagens m WHERE m.conversa_id = c.id AND m.lida_em IS NULL AND m.tipo <> 'sistema' AND m.autor_id <> $1) AS nao_lidas
     FROM conversas c JOIN usuarios uc ON uc.id = c.contratante_id JOIN usuarios uf ON uf.id = c.fornecedor_id
     WHERE (c.contratante_id = $1 OR c.fornecedor_id = $1)
       AND NOT EXISTS (SELECT 1 FROM bloqueios b WHERE (b.bloqueador_id = $1 AND b.bloqueado_id IN (c.contratante_id, c.fornecedor_id) AND b.bloqueado_id <> $1)
                                                    OR (b.bloqueado_id = $1 AND b.bloqueador_id IN (c.contratante_id, c.fornecedor_id) AND b.bloqueador_id <> $1))
     ORDER BY c.ultima_em DESC LIMIT 100`, [usuario.id]);
  return rows.map((c) => ({
    id: Number(c.id), anuncioId: c.anuncio_id ? Number(c.anuncio_id) : null, titulo: c.titulo,
    outroNome: String(c.contratante_id) === String(usuario.id) ? c.fornecedor_nome : c.contratante_nome,
    previa: c.previa ? String(c.previa).slice(0, 80) : null, naoLidas: c.nao_lidas, ultimaEm: c.ultima_em,
  }));
}

export async function totalNaoLidas(usuario) {
  const r = await consulta(
    `SELECT COUNT(*)::int AS n FROM chat_mensagens m JOIN conversas c ON c.id = m.conversa_id
     WHERE (c.contratante_id = $1 OR c.fornecedor_id = $1) AND m.lida_em IS NULL AND m.tipo <> 'sistema' AND m.autor_id <> $1`, [usuario.id]);
  return { naoLidas: r.rows[0].n };
}

/** Mensagens da conversa (só dos participantes). `depois` traz só as novas. Abrir marca as da outra pessoa como lidas. */
/**
 * Onde está o negócio desta conversa, para o chat mostrar o próximo passo (iniciar a corrida, acompanhar no mapa, confirmar a entrega, avaliar).
 * `operacao`: já existe negócio fechado. `pedido`: só existe o pedido/orçamento. null: é só conversa.
 */
async function negocioDaConversa(usuario, c) {
  const { listarOperacoes } = await import('./operacoes.js'); // import tardio: operacoes já importa o chat
  const achada = (await consulta('SELECT id FROM operacoes WHERE (orcamento_id IS NOT NULL AND orcamento_id = $1) OR conversa_id = $2 ORDER BY id DESC LIMIT 1', [c.orcamento_id ?? null, c.id])).rows[0];
  if (achada) {
    const op = (await listarOperacoes(usuario)).find((o) => o.id === Number(achada.id));
    if (op) return { tipo: 'operacao', operacao: { id: op.id, titulo: op.titulo, estado: op.estado, estadoNome: op.estadoNome, papel: op.papel, acoes: op.acoes, compartilhaGps: op.compartilhaGps, podeAvaliar: op.podeAvaliar, origem: op.origem, destino: op.destino } };
  }
  if (c.orcamento_id) {
    const o = (await consulta('SELECT id, status, contratante_id FROM orcamentos WHERE id = $1', [c.orcamento_id])).rows[0];
    if (o) return { tipo: 'pedido', pedido: { id: Number(o.id), status: o.status, papel: String(o.contratante_id) === String(usuario.id) ? 'contratante' : 'prestador' } };
  }
  return null;
}

export async function mensagensDaConversa(usuario, conversaId, { depois = 0 } = {}) {
  const c = await daPessoa(usuario, conversaId);
  await consulta(`UPDATE chat_mensagens SET lida_em = NOW() WHERE conversa_id = $1 AND lida_em IS NULL AND tipo <> 'sistema' AND autor_id <> $2`, [conversaId, usuario.id]);
  const { rows } = await consulta(
    `SELECT id, autor_id, tipo, corpo, criado_em, lida_em, duracao_seg FROM chat_mensagens WHERE conversa_id = $1 AND id > $2 ORDER BY id LIMIT 200`, [conversaId, Number(depois) || 0]);
  const outro = (await consulta('SELECT COALESCE(nome_empresa, nome) AS nome FROM usuarios WHERE id = $1', [outroDe(c, usuario)])).rows[0];
  const bloqueado = await haBloqueio(usuario.id, outroDe(c, usuario));
  return {
    negocio: await negocioDaConversa(usuario, c),
    conversa: { id: Number(c.id), titulo: c.titulo, anuncioId: c.anuncio_id ? Number(c.anuncio_id) : null, orcamentoId: c.orcamento_id ? Number(c.orcamento_id) : null, outroNome: outro?.nome ?? 'Conversa', outroId: Number(outroDe(c, usuario)), bloqueado },
    itens: rows.map((m) => ({ id: Number(m.id), minha: m.tipo !== 'sistema' && String(m.autor_id) === String(usuario.id), sistema: m.tipo === 'sistema', tipo: m.tipo, duracaoSeg: m.duracao_seg ?? null, corpo: m.corpo, em: m.criado_em, lida: m.lida_em != null })),
  };
}

/** Confere quem pode escrever nesta conversa agora (bloqueio entre as pessoas e excesso de mensagens por minuto). */
async function podeEnviar(usuario, conversaId) {
  const c = await daPessoa(usuario, conversaId);
  const outroId = outroDe(c, usuario);
  if (await haBloqueio(usuario.id, outroId)) throw new ErroApp(403, 'Não é possível enviar mensagens para esta pessoa.', 'bloqueado');
  const recentes = (await consulta(`SELECT COUNT(*)::int AS n FROM chat_mensagens WHERE autor_id = $1 AND criado_em > NOW() - INTERVAL '1 minute'`, [usuario.id])).rows[0].n;
  if (recentes >= MAX_POR_MINUTO) throw new ErroApp(429, 'Muitas mensagens seguidas. Aguarde um pouco.', 'muitas_mensagens');
  return { c, outroId };
}

const chaveValida = (k) => (k == null || k === '' ? null : /^[A-Za-z0-9_-]{8,64}$/.test(String(k)) ? String(k) : (() => { throw new ErroApp(400, 'Chave de envio inválida.', 'chave_invalida'); })());

/** Grava a mensagem (texto, foto ou voz) e avisa a outra pessoa. Se a chave de envio já foi usada, devolve a mensagem que já existe. */
async function gravar(usuario, conversaId, outroId, { tipo, corpo, midia = null, mime = null, duracao = null, chave }) {
  const penultima = (await consulta(`SELECT criado_em FROM chat_mensagens WHERE conversa_id = $1 AND autor_id = $2 ORDER BY id DESC LIMIT 1`, [conversaId, usuario.id])).rows[0];
  let gravada;
  try {
    gravada = await transacao(async (db) => {
      const r = await db.query(`INSERT INTO chat_mensagens (conversa_id, autor_id, tipo, corpo, midia, midia_mime, duracao_seg, chave_envio) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, criado_em`, [conversaId, usuario.id, tipo, corpo, midia, mime, duracao, chave]);
      await db.query('UPDATE conversas SET ultima_em = NOW() WHERE id = $1', [conversaId]);
      return r.rows[0];
    });
  } catch (e) {
    if (e.code !== '23505' || !chave) throw e;
    const ja = (await consulta('SELECT id, criado_em FROM chat_mensagens WHERE conversa_id = $1 AND autor_id = $2 AND chave_envio = $3', [conversaId, usuario.id, chave])).rows[0];
    return { id: Number(ja.id), em: ja.criado_em, repetida: true };
  }
  // Um aviso no celular da outra pessoa, sem repetir a cada mensagem (no máximo um por minuto por conversa).
  if (!penultima || Date.now() - new Date(penultima.criado_em).getTime() > 60000) {
    await enviarPush(outroId, { titulo: `Nova mensagem de ${primeiroNome(usuario.nome)}`, corpo: corpo.slice(0, 80), dados: { tipo: 'chat', conversaId: Number(conversaId) } });
  }
  return { id: Number(gravada.id), em: gravada.criado_em };
}

export async function enviarMensagem(usuario, conversaId, { corpo, chaveEnvio }) {
  const chave = chaveValida(chaveEnvio);
  const texto = String(corpo ?? '').trim().replace(/[ \t]+/g, ' ');
  if (!texto) throw new ErroApp(400, 'Escreva a mensagem.', 'mensagem_vazia');
  if (texto.length > 1000) throw new ErroApp(400, 'A mensagem pode ter no máximo 1.000 letras.', 'mensagem_longa');
  const { outroId } = await podeEnviar(usuario, conversaId);
  if (temPalavraProibida(texto)) throw new ErroApp(400, 'A mensagem tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');

  // Contato fora do app só é livre quando os DOIS já têm o WhatsApp liberado pelo plano (Básico ou acima).
  const outro = (await consulta('SELECT * FROM usuarios WHERE id = $1', [outroId])).rows[0];
  const livre = await contatoLivre(usuario, outro);
  if (!livre) {
    const tentativas = Number((await consulta(`SELECT COUNT(*) AS n FROM chat_bloqueadas WHERE autor_id = $1 AND criado_em > NOW() - INTERVAL '${PAUSA_HORAS} hours'`, [usuario.id])).rows[0].n);
    if (tentativas >= TENTATIVAS_PARA_PAUSAR) {
      throw new ErroApp(429, 'Você tentou enviar contato várias vezes, então o chat ficou pausado para você por algumas horas. O WhatsApp é liberado no Plano Básico. Se foi um engano, a nossa equipe pode ajudar.', 'chat_pausado');
    }
    let r = analisarContato(texto);
    if (!r.bloqueado) {
      // telefone mandado em pedaços ("66", depois "99999", depois "1234"): olha as últimas mensagens da mesma pessoa
      const antes = (await consulta(`SELECT corpo FROM chat_mensagens WHERE conversa_id = $1 AND autor_id = $2 AND tipo = 'texto' AND criado_em > NOW() - INTERVAL '30 minutes' ORDER BY id DESC LIMIT 10`, [conversaId, usuario.id])).rows.map((m) => m.corpo).reverse();
      r = analisarSequencia(antes, texto);
    }
    if (r.bloqueado) {
      await consulta('INSERT INTO chat_bloqueadas (conversa_id, autor_id, corpo, motivo) VALUES ($1, $2, $3, $4)', [conversaId, usuario.id, texto, r.motivo]);
      throw new ErroApp(422, TEXTO_DO_BLOQUEIO[r.motivo], 'mensagem_bloqueada', { motivo: r.motivo });
    }
  }
  return gravar(usuario, conversaId, outroId, { tipo: 'texto', corpo: texto, chave });
}

const AUDIOS = new Set(['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/3gpp', 'audio/wav']);
export const LIMITE_VOZ_BYTES = 1.5 * 1024 * 1024;
export const LIMITE_VOZ_SEG = 120;

/** Foto ou mensagem de voz. Não dá para ler número de telefone dentro de imagem ou áudio, por isso a regra do plano é decidida em regras.midiaNoGratuito (painel > Planos e regras). */
export async function enviarMidia(usuario, conversaId, { tipo, dados, mime, duracaoSeg, chaveEnvio }) {
  const chave = chaveValida(chaveEnvio);
  if (tipo !== 'foto' && tipo !== 'voz') throw new ErroApp(400, 'Envie uma foto ou uma mensagem de voz.', 'tipo_invalido');
  if (!(await regras()).midiaNoGratuito && !podeVerWhatsApp(await planoDo(usuario))) throw new ErroApp(403, 'Foto e voz no chat fazem parte do Plano Básico.', 'recurso_do_plano');
  let buf; let tipoMime; let duracao = null;
  if (tipo === 'foto') {
    const f = lerImagem(dados); buf = f.buf; tipoMime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[f.ext];
  } else {
    tipoMime = String(mime ?? '').toLowerCase().split(';')[0];
    if (!AUDIOS.has(tipoMime)) throw new ErroApp(400, 'Formato de áudio não aceito.', 'audio_formato');
    buf = Buffer.from(String(dados ?? '').replace(/^data:[^,]*,/, ''), 'base64');
    if (buf.length < 200) throw new ErroApp(400, 'Áudio vazio ou muito curto.', 'audio_invalido');
    if (buf.length > LIMITE_VOZ_BYTES) throw new ErroApp(400, 'Mensagem de voz grande demais.', 'audio_grande');
    duracao = Math.round(Number(duracaoSeg));
    if (!Number.isFinite(duracao) || duracao < 1) throw new ErroApp(400, 'Mensagem de voz muito curta.', 'audio_curto');
    if (duracao > LIMITE_VOZ_SEG) throw new ErroApp(400, 'A mensagem de voz pode ter no máximo 2 minutos.', 'audio_longo');
  }
  const { outroId } = await podeEnviar(usuario, conversaId);
  return gravar(usuario, conversaId, outroId, { tipo, corpo: tipo === 'foto' ? 'Foto' : 'Mensagem de voz', midia: buf, mime: tipoMime, duracao, chave });
}

/** A foto ou o áudio de uma mensagem: só quem participa da conversa. */
export async function midiaDaMensagem(usuario, conversaId, mensagemId) {
  await daPessoa(usuario, conversaId);
  const m = (await consulta(`SELECT midia, midia_mime FROM chat_mensagens WHERE id = $1 AND conversa_id = $2 AND midia IS NOT NULL`, [mensagemId, conversaId])).rows[0];
  if (!m) throw new ErroApp(404, 'Mídia não encontrada.', 'nao_encontrado');
  return { mime: m.midia_mime, dados: m.midia.toString('base64') };
}

// ---------------- Revisão pela equipe ----------------
export async function bloqueadasParaRevisao(situacao = 'pendente') {
  const { rows } = await consulta(
    `SELECT b.*, u.nome AS autor_nome FROM chat_bloqueadas b LEFT JOIN usuarios u ON u.id = b.autor_id WHERE b.situacao = $1 ORDER BY b.criado_em DESC LIMIT 100`, [situacao]);
  return rows.map((b) => ({ id: Number(b.id), conversaId: b.conversa_id ? Number(b.conversa_id) : null, autor: b.autor_nome, corpo: b.corpo, motivo: b.motivo, situacao: b.situacao, criadoEm: b.criado_em }));
}

export async function revisarBloqueada(id, situacao) {
  if (!['confirmada', 'falso_positivo'].includes(situacao)) throw new ErroApp(400, 'Situação inválida.', 'situacao');
  const r = await consulta('UPDATE chat_bloqueadas SET situacao = $2 WHERE id = $1 RETURNING id', [id, situacao]);
  if (!r.rowCount) throw new ErroApp(404, 'Registro não encontrado.', 'nao_encontrado');
  return { id: Number(id), situacao };
}
