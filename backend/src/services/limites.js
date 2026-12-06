// Limites do plano, conferidos no servidor. O app só mostra; quem decide é este arquivo.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { PLANOS } from '../lib/planos.js';
import { regras, limitesDoPlano } from './regras.js';
import { planoDo } from './assinaturas.js';

/** Pedidos "ativos" = ainda esperando resposta ou negociação. Concluído, recusado ou cancelado libera a vaga (e continua no histórico). */
export const PEDIDO_ATIVO = ['enviado', 'respondido', 'proposta'];

/**
 * Quanto a pessoa está usando agora.
 * Oferta = anúncio no ar (frete, máquina, implemento ou serviço). Pedido de transporte = solicitação a um anúncio de frete.
 * Pausar ou remover um anúncio libera a vaga; nada é apagado.
 */
export async function usoDoPlano(usuarioId, db = { query: consulta }) {
  const ofertas = await db.query(`SELECT COUNT(*)::int AS n FROM anuncios WHERE fornecedor_id = $1 AND status = 'ativo'`, [usuarioId]);
  const pedidos = await db.query(
    `SELECT COUNT(*)::int AS n FROM orcamentos o JOIN anuncios a ON a.id = o.anuncio_id
     WHERE o.contratante_id = $1 AND a.categoria = 'fretes' AND o.status = ANY($2)`, [usuarioId, PEDIDO_ATIVO]);
  // Carga aberta (demanda publicada para motoristas na estrada) também é um pedido de transporte ativo.
  const cargas = await db.query(`SELECT COUNT(*)::int AS n FROM pedidos_carga WHERE contratante_id = $1 AND status = 'aberta' AND expira_em >= CURRENT_DATE`, [usuarioId]);
  const demandas = await db.query(`SELECT COUNT(*)::int AS n FROM demandas WHERE contratante_id = $1 AND status = 'aberta' AND expira_em >= CURRENT_DATE`, [usuarioId]);
  return { ofertasAtivas: ofertas.rows[0].n, pedidosAtivos: pedidos.rows[0].n + cargas.rows[0].n + demandas.rows[0].n };
}

const TEXTO = {
  ofertasAtivas: (n) => `No plano Gratuito você pode ter até ${n} ofertas ativas. Pause ou remova uma para publicar outra, ou conheça o Plano Básico.`,
  pedidosAtivos: (n) => `No plano Gratuito você pode ter até ${n} pedidos ativos (transporte, cargas abertas e "Preciso de…"). Conclua ou cancele um para fazer outro, ou conheça o Plano Básico.`,
};

/**
 * Barra a ação quando o limite do plano já foi usado. `tipo`: 'ofertasAtivas' | 'pedidosAtivos'.
 * Dentro de uma transação, `db` e o bloqueio por usuário impedem que dois pedidos simultâneos furem o limite.
 */
export async function exigirVaga(usuario, tipo, db) {
  const plano = await planoDo(usuario);
  const limite = limitesDoPlano(plano, await regras(), PLANOS)[tipo];
  if (limite == null) return; // plano sem limite definido (Básico e Pró ainda não têm números aprovados)
  if (db) await db.query('SELECT pg_advisory_xact_lock($1)', [usuario.id]);
  const uso = (await usoDoPlano(usuario.id, db ?? undefined))[tipo];
  if (Math.max(limite - uso, 0) === 0) throw new ErroApp(403, TEXTO[tipo](limite), 'limite_plano', { tipo, limite, emUso: uso, plano });
}
