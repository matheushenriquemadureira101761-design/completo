// Perfil público de quem oferece serviço: logo, nome da empresa, apresentação, fotos, selo e reputação.
import crypto from 'node:crypto';
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { lerImagem } from '../lib/imagem.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { exigirSemContatoNoTexto } from '../lib/contato.js';
import { salvarFoto, apagarFoto, urlFoto } from './armazenamento.js';

const MAX_FOTOS = 8;

/** Nome que aparece para os outros: o da empresa, se tiver; senão o da pessoa. */
export const nomeExibido = (u) => u.nome_empresa || u.nome;
export const urlLogo = (arquivo) => (arquivo ? urlFoto(arquivo) : null);

export function validarTextos({ nomeEmpresa, sobre }) {
  const campos = {};
  if (nomeEmpresa !== undefined) {
    const n = String(nomeEmpresa ?? '').trim().replace(/\s+/g, ' ');
    if (n.length > 60) throw new ErroApp(400, 'O nome da empresa pode ter no máximo 60 letras.', 'nome_empresa');
    if (n && temPalavraProibida(n)) throw new ErroApp(400, 'Esse texto tem palavras que não são permitidas.', 'palavra_proibida');
    exigirSemContatoNoTexto(n);
    campos.nome_empresa = n || null;
  }
  if (sobre !== undefined) {
    const t = String(sobre ?? '').trim();
    if (t.length > 600) throw new ErroApp(400, 'A apresentação pode ter no máximo 600 letras.', 'sobre');
    if (t && temPalavraProibida(t)) throw new ErroApp(400, 'Esse texto tem palavras que não são permitidas.', 'palavra_proibida');
    exigirSemContatoNoTexto(t);
    campos.sobre = t || null;
  }
  return campos;
}

export async function trocarLogo(usuario, base64) {
  const { buf, ext } = lerImagem(base64);
  const nome = `l${usuario.id}-${crypto.randomBytes(10).toString('hex')}.${ext}`;
  await salvarFoto(nome, buf, ext);
  const antes = (await consulta('SELECT logo FROM usuarios WHERE id = $1', [usuario.id])).rows[0]?.logo;
  await consulta('UPDATE usuarios SET logo = $2 WHERE id = $1', [usuario.id, nome]);
  if (antes) await apagarFoto(antes);
  return { logo: urlFoto(nome) };
}

export async function tirarLogo(usuario) {
  const antes = (await consulta('UPDATE usuarios SET logo = NULL WHERE id = $1 RETURNING (SELECT logo FROM usuarios WHERE id = $1) AS antes', [usuario.id])).rows[0]?.antes;
  if (antes) await apagarFoto(antes);
  return { logo: null };
}

export async function adicionarFoto(usuario, base64) {
  const total = (await consulta('SELECT COUNT(*)::int AS n FROM perfil_fotos WHERE usuario_id = $1', [usuario.id])).rows[0].n;
  if (total >= MAX_FOTOS) throw new ErroApp(400, `O perfil pode ter até ${MAX_FOTOS} fotos.`, 'muitas_fotos');
  const { buf, ext } = lerImagem(base64);
  const nome = `p${usuario.id}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
  await salvarFoto(nome, buf, ext);
  const r = await consulta('INSERT INTO perfil_fotos (usuario_id, arquivo, ordem) VALUES ($1, $2, $3) RETURNING id', [usuario.id, nome, total]);
  return { id: Number(r.rows[0].id), url: urlFoto(nome) };
}

export async function removerFoto(usuario, fotoId) {
  const r = (await consulta('DELETE FROM perfil_fotos WHERE id = $1 AND usuario_id = $2 RETURNING arquivo', [fotoId, usuario.id])).rows[0];
  if (r) await apagarFoto(r.arquivo);
  return { ok: true };
}

/** O que a própria pessoa edita na tela "Editar perfil". */
export async function meuPerfil(usuario) {
  const u = (await consulta('SELECT nome_empresa, sobre, logo, verificado_em FROM usuarios WHERE id = $1', [usuario.id])).rows[0];
  const fotos = (await consulta('SELECT id, arquivo FROM perfil_fotos WHERE usuario_id = $1 ORDER BY ordem, id', [usuario.id])).rows;
  return { nomeEmpresa: u.nome_empresa ?? '', sobre: u.sobre ?? '', logo: urlLogo(u.logo), verificado: Boolean(u.verificado_em), fotos: fotos.map((f) => ({ id: Number(f.id), url: urlFoto(f.arquivo) })) };
}

/** Perfil visto por outras pessoas (inclusive visitante). Sem WhatsApp, CPF ou CNPJ. */
export async function perfilPublicoDe(id, listarAnunciosDe) {
  const u = (await consulta(`SELECT id, nome, nome_empresa, sobre, logo, profissao, cidade, uf, criado_em, verificado_em, suspenso_em FROM usuarios WHERE id = $1`, [id])).rows[0];
  if (!u || u.suspenso_em) throw new ErroApp(404, 'Perfil não encontrado.', 'nao_encontrado');
  const fotos = (await consulta('SELECT id, arquivo FROM perfil_fotos WHERE usuario_id = $1 ORDER BY ordem, id', [id])).rows;
  const rep = (await consulta(`SELECT ROUND(AVG(nota)::numeric, 1) AS media, COUNT(*)::int AS total FROM avaliacoes WHERE fornecedor_id = $1`, [id])).rows[0];
  const feitos = (await consulta(`SELECT COUNT(*)::int AS n FROM operacoes WHERE prestador_id = $1 AND estado = 'concluido'`, [id])).rows[0].n;
  return {
    id: Number(u.id), nome: nomeExibido(u), nomePessoa: u.nome, empresa: Boolean(u.nome_empresa), profissao: u.profissao ?? null, sobre: u.sobre ?? null,
    logo: urlLogo(u.logo), verificado: Boolean(u.verificado_em), cidade: u.cidade, uf: u.uf, desde: u.criado_em,
    fotos: fotos.map((f) => ({ id: Number(f.id), url: urlFoto(f.arquivo) })),
    nota: rep.total ? Number(rep.media) : null, avaliacoes: rep.total, negociosConcluidos: feitos,
    anuncios: await listarAnunciosDe(id),
  };
}
