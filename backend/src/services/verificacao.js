// Verificacao de identidade. A pessoa envia a foto do documento; a equipe confere e aprova ou recusa.
// O documento fica no banco e so sai pela rota da equipe. Apos a decisao, o arquivo e apagado (LGPD): fica so o resultado.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { lerImagem } from '../lib/imagem.js';
import { enviarPush } from './mensagens/push.js';

export const TIPOS_DOC = { cnh: 'CNH', rg: 'RG', cnpj: 'Cartão CNPJ', crlv: 'Documento do veículo (CRLV)' };
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export async function minhaVerificacao(usuario) {
  const u = (await consulta('SELECT verificado_em FROM usuarios WHERE id = $1', [usuario.id])).rows[0];
  const v = (await consulta('SELECT tipo, status, motivo, criado_em FROM documentos_identidade WHERE usuario_id = $1 ORDER BY id DESC LIMIT 1', [usuario.id])).rows[0];
  return { verificado: Boolean(u?.verificado_em), ultima: v ? { tipo: v.tipo, tipoNome: TIPOS_DOC[v.tipo], status: v.status, motivo: v.motivo, enviadaEm: v.criado_em } : null };
}

export async function enviarDocumento(usuario, corpo) {
  if (!TIPOS_DOC[corpo?.tipo]) throw new ErroApp(400, 'Escolha o tipo de documento.', 'tipo_invalido');
  const u = (await consulta('SELECT verificado_em FROM usuarios WHERE id = $1', [usuario.id])).rows[0];
  if (u?.verificado_em) throw new ErroApp(409, 'Sua identidade já está confirmada.', 'ja_verificado');
  const { buf, ext } = lerImagem(corpo.foto);
  try {
    await consulta('INSERT INTO documentos_identidade (usuario_id, tipo, documento, mime) VALUES ($1, $2, $3, $4)', [usuario.id, corpo.tipo, buf, MIME[ext]]);
  } catch (e) {
    if (e.code === '23505') throw new ErroApp(409, 'Você já tem um documento em análise. Aguarde a resposta.', 'ja_pendente');
    throw e;
  }
  return minhaVerificacao(usuario);
}

export async function pendentes() {
  const r = await consulta(`SELECT v.id, v.tipo, v.criado_em, u.id AS usuario_id, u.nome, u.cidade, u.uf FROM documentos_identidade v JOIN usuarios u ON u.id = v.usuario_id WHERE v.status = 'pendente' ORDER BY v.id`);
  return r.rows.map((x) => ({ id: Number(x.id), tipo: x.tipo, tipoNome: TIPOS_DOC[x.tipo], enviadaEm: x.criado_em, usuario: { id: Number(x.usuario_id), nome: x.nome, cidade: x.cidade, uf: x.uf } }));
}

export async function documento(id) {
  const v = (await consulta(`SELECT documento, mime FROM documentos_identidade WHERE id = $1 AND status = 'pendente'`, [id])).rows[0];
  if (!v?.documento) throw new ErroApp(404, 'Documento não disponível.', 'nao_encontrado');
  return v;
}

export async function decidir(id, corpo) {
  const aprovar = corpo?.decisao === 'aprovar';
  if (!aprovar && corpo?.decisao !== 'recusar') throw new ErroApp(400, 'Informe a decisão: aprovar ou recusar.', 'decisao_invalida');
  const motivo = String(corpo?.motivo ?? '').trim().slice(0, 200) || null;
  if (!aprovar && !motivo) throw new ErroApp(400, 'Explique o motivo da recusa.', 'motivo_obrigatorio');
  const r = await consulta(`UPDATE documentos_identidade SET status = $2, motivo = $3, analisado_em = now(), documento = NULL WHERE id = $1 AND status = 'pendente' RETURNING usuario_id`, [id, aprovar ? 'aprovada' : 'recusada', motivo]);
  if (!r.rows[0]) throw new ErroApp(404, 'Pedido não encontrado ou já analisado.', 'nao_encontrado');
  const uid = r.rows[0].usuario_id;
  if (aprovar) await consulta('UPDATE usuarios SET verificado_em = now() WHERE id = $1', [uid]);
  await enviarPush(uid, aprovar
    ? { titulo: 'Identidade confirmada', corpo: 'Seu perfil agora tem o selo de verificado.', dados: { tipo: 'verificacao' } }
    : { titulo: 'Documento recusado', corpo: motivo, dados: { tipo: 'verificacao' } }).catch(() => {});
  return { ok: true };
}
