// Notificações do app. Todo aviso fica guardado na caixa de notificações (para ver depois) e, se a pessoa tiver o app
// com permissão, também vai como push (Expo). Textos neutros: só avisos, sem link de pagamento.
import { consulta } from '../../db.js';

export async function enviarPush(usuarioId, { titulo, corpo, dados = {} }) {
  // 1) Caixa de entrada: nunca depende de o aparelho aceitar push.
  try {
    await consulta('INSERT INTO notificacoes (usuario_id, tipo, titulo, corpo, dados) VALUES ($1, $2, $3, $4, $5)',
      [usuarioId, String(dados.tipo ?? 'aviso'), String(titulo).slice(0, 120), String(corpo ?? '').slice(0, 300), JSON.stringify(dados)]);
  } catch (e) { console.warn('[Notificações] não guardou:', e.message); }

  // 2) Push no celular.
  const tokens = (await consulta('SELECT token FROM push_tokens WHERE usuario_id = $1', [usuarioId])).rows.map((r) => r.token);
  if (tokens.length === 0) return { enviados: 0 };
  const mensagens = tokens.map((to) => ({ to, title: titulo, body: corpo, data: dados, sound: 'default' }));
  try {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(mensagens),
    });
    const resp = await r.json().catch(() => ({}));
    // Remove aparelhos que desinstalaram o app
    const invalidos = (resp.data || []).map((d, i) => (d?.details?.error === 'DeviceNotRegistered' ? tokens[i] : null)).filter(Boolean);
    if (invalidos.length) await consulta('DELETE FROM push_tokens WHERE token = ANY($1)', [invalidos]);
    return { enviados: tokens.length - invalidos.length };
  } catch (e) {
    console.warn('[Push] falhou:', e.message);
    return { enviados: 0, erro: e.message };
  }
}

/** Apaga avisos com mais de 90 dias (a caixa não cresce para sempre). */
export async function limparNotificacoesAntigas() {
  const r = await consulta(`DELETE FROM notificacoes WHERE criado_em < NOW() - INTERVAL '90 days'`);
  return r.rowCount;
}
