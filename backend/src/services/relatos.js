// Relatos de problema: a pessoa vê "Erro 1042" na tela, toca em "Enviar este erro para a equipe" (ou conta o que aconteceu na Conta)
// e a equipe vê no painel o número, a tela, o aparelho e a pessoa.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { codigosNumerados } from '../lib/codigosErro.js';

const limpar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const inteiro = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 100000 ? Number(v) : null);

export async function registrar({ usuario, ip }, corpo = {}) {
  const descricao = limpar(corpo.descricao, 800);
  const numero = inteiro(corpo.numero);
  if (!numero && descricao.length < 5) throw new ErroApp(400, 'Conte em poucas palavras o que aconteceu.', 'relato_vazio');
  const recentes = Number((await consulta(`SELECT COUNT(*) AS n FROM relatos_erro WHERE criado_em > NOW() - INTERVAL '1 hour' AND ${usuario?.id ? 'usuario_id = $1' : 'ip = $1'}`, [usuario?.id ?? ip ?? ''])).rows[0].n);
  if (recentes >= 20) throw new ErroApp(429, 'Você já enviou vários relatos. Aguarde um pouco.', 'relatos_demais');
  const { rows } = await consulta(
    `INSERT INTO relatos_erro (usuario_id, ip, numero, codigo, status_http, mensagem, tela, plataforma, versao_app, descricao)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [usuario?.id || null, ip ?? null, numero, limpar(corpo.codigo, 80) || null, inteiro(corpo.status), limpar(corpo.mensagem, 300) || null, limpar(corpo.tela, 120) || null, limpar(corpo.plataforma, 20) || null, limpar(corpo.versao, 20) || null, descricao]);
  return { ok: true, protocolo: Number(rows[0].id) };
}

export async function listar(situacao = 'novo') {
  const { rows } = await consulta(
    `SELECT r.*, u.nome AS usuario_nome, u.whatsapp FROM relatos_erro r LEFT JOIN usuarios u ON u.id = r.usuario_id WHERE r.situacao = $1 ORDER BY r.criado_em DESC LIMIT 200`, [situacao === 'resolvido' ? 'resolvido' : 'novo']);
  const nomes = Object.fromEntries(Object.entries(codigosNumerados()).map(([c, n]) => [n, c]));
  return { itens: rows.map((r) => ({ id: Number(r.id), numero: r.numero, codigo: r.codigo || (r.numero ? nomes[r.numero] ?? null : null), status: r.status_http, mensagem: r.mensagem, tela: r.tela, plataforma: r.plataforma, versao: r.versao_app, descricao: r.descricao, pessoa: r.usuario_nome ?? 'sem conta', whatsapp: r.whatsapp ? `${String(r.whatsapp).slice(2, 4)} ${String(r.whatsapp).slice(4)}` : '', criadoEm: r.criado_em })) };
}

export async function resolver(id) {
  const r = await consulta(`UPDATE relatos_erro SET situacao = 'resolvido' WHERE id = $1 AND situacao = 'novo'`, [id]);
  if (!r.rowCount) throw new ErroApp(404, 'Relato não encontrado ou já resolvido.', 'nao_encontrado');
  return { ok: true };
}
