// Caixa de notificações: o que a pessoa recebeu (e ainda não viu).
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';

export async function listarNotificacoes(usuario, { antes = 0 } = {}) {
  const corte = Number(antes) > 0 ? Number(antes) : Number.MAX_SAFE_INTEGER;
  const { rows } = await consulta(
    `SELECT id, tipo, titulo, corpo, dados, lida_em, criado_em FROM notificacoes WHERE usuario_id = $1 AND id < $2 ORDER BY id DESC LIMIT 40`, [usuario.id, corte]);
  const n = (await consulta('SELECT COUNT(*)::int AS n FROM notificacoes WHERE usuario_id = $1 AND lida_em IS NULL', [usuario.id])).rows[0].n;
  const jaRespondeu = (await consulta('SELECT aviso_rota FROM usuarios WHERE id = $1', [usuario.id])).rows[0]?.aviso_rota != null;
  return {
    naoLidas: n,
    itens: rows.map((x) => ({ id: Number(x.id), tipo: x.tipo, titulo: x.titulo, corpo: x.corpo, dados: x.dados, lida: x.lida_em != null, em: x.criado_em, pergunta: x.dados?.perguntar === true && !jaRespondeu })),
    proxima: rows.length === 40 ? Number(rows[rows.length - 1].id) : null,
  };
}

export async function totalNaoLidas(usuario) {
  return { naoLidas: (await consulta('SELECT COUNT(*)::int AS n FROM notificacoes WHERE usuario_id = $1 AND lida_em IS NULL', [usuario.id])).rows[0].n };
}

export async function marcarLida(usuario, id) {
  const r = await consulta('UPDATE notificacoes SET lida_em = COALESCE(lida_em, NOW()) WHERE id = $1 AND usuario_id = $2 RETURNING id', [id, usuario.id]);
  if (!r.rowCount) throw new ErroApp(404, 'Aviso não encontrado.', 'aviso_inexistente');
  return { id: Number(id), lida: true };
}

export async function marcarTodasLidas(usuario) {
  const r = await consulta('UPDATE notificacoes SET lida_em = NOW() WHERE usuario_id = $1 AND lida_em IS NULL', [usuario.id]);
  return { marcadas: r.rowCount };
}
