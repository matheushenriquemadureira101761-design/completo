// Guia da região: empresas e serviços do campo cadastrados à mão pela equipe (informação comercial pública).
// Regras: só empresa (não pessoa física), telefone comercial, sem nota ou avaliação, sem convite nem mensagem automática.
// Cada cadastro aparece como "identificado" e a própria empresa pode pedir para reivindicar, corrigir ou remover.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { cidadeExiste, soDigitos, DDDS_VALIDOS } from '../lib/validacao.js';
import { planoDo } from './assinaturas.js';
import { podeVerWhatsApp } from '../lib/planos.js';

export const TIPOS = {
  oficina: 'Oficina e conserto de máquinas',
  drone: 'Pulverização com drone',
  aviacao: 'Aviação agrícola',
  guincho: 'Guincho e remoção',
  revenda: 'Revenda de peças e máquinas',
  transportadora: 'Transportadora e fretes',
  locacao: 'Locação de máquinas',
  outro: 'Outros serviços do campo',
};

const limpar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function telefoneComercial(v) {
  const d = soDigitos(v).replace(/^55(?=\d{10,11}$)/, '');
  if (!d) return '';
  if (/^0800\d{6,7}$/.test(d)) return d;
  if (!/^\d{10,11}$/.test(d) || !DDDS_VALIDOS.includes(Number(d.slice(0, 2)))) throw new ErroApp(400, 'Telefone inválido. Use DDD + número (10 ou 11 dígitos) ou 0800.', 'telefone');
  return d;
}
const mostrarTelefone = (d) => (!d ? '' : d.startsWith('0800') ? `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`);

function cnpjValido(c) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1+$/.test(c)) return false;
  const dig = (n) => { let s = 0; let p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dig(12) === Number(c[12]) && dig(13) === Number(c[13]);
}

function siteValido(v) {
  const s = limpar(v, 200);
  if (!s) return '';
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); if (/^https?:$/.test(u.protocol) && u.hostname.includes('.')) return u.toString().slice(0, 200); } catch { /* cai no erro */ }
  throw new ErroApp(400, 'Endereço do site inválido. Exemplo: www.empresa.com.br', 'site');
}

function fotoValida(v) {
  const s = limpar(v, 300);
  if (!s) return '';
  try { const u = new URL(s); if (u.protocol === 'https:' && u.hostname.includes('.')) return u.toString().slice(0, 300); } catch { /* cai no erro */ }
  throw new Error('FOTO');
}

function emailValido(v) {
  const s = limpar(v, 120).toLowerCase();
  if (!s) return '';
  if (!/^[^s@]+@[^s@]+.[^s@]{2,}$/.test(s)) throw new ErroApp(400, 'E-mail inválido. Exemplo: contato@empresa.com.br', 'email');
  return s;
}
// WhatsApp só para celular (11 dígitos, 9 depois do DDD). Telefone fixo não tem WhatsApp: aparece só como número.
const ehCelular = (d) => /^d{2}9d{8}$/.test(d);

function validar(corpo = {}) {
  const nome = limpar(corpo.nome, 120);
  if (nome.length < 2) throw new ErroApp(400, 'Digite o nome da empresa.', 'nome');
  if (!TIPOS[corpo.tipo]) throw new ErroApp(400, 'Escolha o tipo de serviço da lista.', 'tipo');
  const cidade = limpar(corpo.cidade, 80); const uf = limpar(corpo.uf, 2).toUpperCase();
  if (!cidadeExiste(cidade, uf)) throw new ErroApp(400, 'Escolha a cidade da lista (com a UF).', 'cidade');
  if (corpo.comercial !== true) throw new ErroApp(400, 'Confirme que é uma empresa e que o telefone é comercial e público. Pessoa física não entra no guia.', 'comercial');
  const cnpj = soDigitos(corpo.cnpj);
  if (cnpj && !cnpjValido(cnpj)) throw new ErroApp(400, 'CNPJ inválido. Confira os 14 números ou deixe em branco.', 'cnpj');
  let foto; try { foto = fotoValida(corpo.foto); } catch { throw new ErroApp(400, 'Endereço da foto inválido. Use o link da imagem, começando com https://', 'foto'); }
  return { email: emailValido(corpo.email), foto, site: siteValido(corpo.site), nome, tipo: corpo.tipo, servicos: limpar(corpo.servicos, 300), cidade, uf, endereco: limpar(corpo.endereco, 200), telefone: telefoneComercial(corpo.telefone), cnpj, fonte: limpar(corpo.fonte, 200) };
}

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Distância de edição (quantas letras trocar, tirar ou pôr para uma palavra virar a outra).
function distancia(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
/** Busca que aceita erro de digitação: cada palavra buscada precisa estar no texto, escrita igual ou com 1 a 2 letras erradas. */
export function combinaBusca(busca, texto) {
  const palavras = semAcento(texto).split(/[^a-z0-9]+/).filter(Boolean);
  const inteiro = semAcento(texto);
  return semAcento(busca).split(/[^a-z0-9]+/).filter(Boolean).every((t) => {
    if (inteiro.includes(t)) return true;
    const tolera = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
    return tolera > 0 && palavras.some((w) => distancia(t, w) <= tolera || (w.length > t.length && distancia(t, w.slice(0, t.length)) <= tolera));
  });
}

function paraOApp(e, mostrarFone = true) {
  return { id: Number(e.id), nome: e.nome, tipo: e.tipo, tipoNome: TIPOS[e.tipo], servicos: e.servicos, cidade: e.cidade, uf: e.uf, endereco: e.endereco, site: e.site || '', foto: e.foto || '', email: mostrarFone ? e.email || '' : '', whatsapp: mostrarFone && ehCelular(e.telefone) ? `55${e.telefone}` : '', temContato: Boolean(e.telefone || e.email), lat: e.lat ?? null, lng: e.lng ?? null, temTelefone: Boolean(e.telefone), telefone: mostrarFone ? e.telefone : '', telefoneBR: mostrarFone ? mostrarTelefone(e.telefone) : '', situacao: 'identificada' };
}

/** Lista para o app. Mostra primeiro a cidade da pessoa, depois o resto do estado, depois o resto. Nunca devolve fonte ou dado interno. */
export async function listar({ cidade, uf, tipo, q, usuario }) {
  // Telefone das empresas: só para quem está no Básico (inclui os 7 dias de teste) ou no Pró. No Gratuito e para visitante, não aparece.
  const verFone = usuario?.id ? podeVerWhatsApp(await planoDo(usuario)) : false;
  const params = [];
  const onde = ['visivel'];
  if (tipo) { if (!TIPOS[tipo]) throw new ErroApp(400, 'Tipo de serviço inválido.', 'tipo'); params.push(tipo); onde.push(`tipo = $${params.length}`); }
  const { rows } = await consulta(`SELECT * FROM guia_empresas WHERE ${onde.join(' AND ')} ORDER BY nome LIMIT 1000`, params);
  const busca = semAcento(q ?? '').trim();
  const lista = rows.filter((e) => !busca || combinaBusca(busca, `${e.nome} ${e.servicos} ${TIPOS[e.tipo]} ${e.cidade}`));
  const peso = (e) => (e.cidade === cidade && e.uf === uf ? 0 : e.uf === uf ? 1 : 2);
  lista.sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { tipos: Object.entries(TIPOS).map(([id, nome]) => ({ id, nome })), telefoneLiberado: verFone, itens: lista.slice(0, 300).map((e) => paraOApp(e, verFone)) };
}

/** Pedido da própria empresa (ou de quem a representa): é minha, corrigir ou remover. Vai para a fila da equipe; nada é automático. */
export async function pedir(usuario, empresaId, { tipo, mensagem }) {
  if (!['minha', 'corrigir', 'remover'].includes(tipo)) throw new ErroApp(400, 'Escolha: é minha empresa, corrigir ou remover.', 'tipo');
  const texto = limpar(mensagem, 500);
  if (tipo !== 'remover' && texto.length < 5) throw new ErroApp(400, 'Conte em poucas palavras o que você precisa (como falar com você, o que corrigir).', 'mensagem');
  const e = (await consulta('SELECT id FROM guia_empresas WHERE id = $1 AND visivel', [empresaId])).rows[0];
  if (!e) throw new ErroApp(404, 'Empresa não encontrada.', 'nao_encontrado');
  const repetido = (await consulta(`SELECT 1 FROM guia_pedidos WHERE empresa_id = $1 AND usuario_id = $2 AND tipo = $3 AND status = 'aberto'`, [empresaId, usuario.id, tipo])).rowCount;
  if (repetido) return { ok: true, repetido: true };
  await consulta('INSERT INTO guia_pedidos (empresa_id, usuario_id, tipo, mensagem) VALUES ($1, $2, $3, $4)', [empresaId, usuario.id, tipo, texto]);
  return { ok: true, repetido: false };
}

// ---------------- Equipe (painel) ----------------
const paraEquipe = (e) => ({ ...paraOApp(e), cnpj: e.cnpj, fonte: e.fonte, visivel: e.visivel, criadoEm: e.criado_em });

export async function listarEquipe({ q, tipo } = {}) {
  const params = []; const onde = ['TRUE'];
  if (tipo && TIPOS[tipo]) { params.push(tipo); onde.push(`tipo = $${params.length}`); }
  const { rows } = await consulta(`SELECT * FROM guia_empresas WHERE ${onde.join(' AND ')} ORDER BY uf, cidade, nome LIMIT 1000`, params);
  const busca = semAcento(q ?? '').trim();
  const itens = rows.filter((e) => !busca || semAcento(`${e.nome} ${e.cidade} ${e.servicos}`).includes(busca)).map(paraEquipe);
  return { tipos: Object.entries(TIPOS).map(([id, nome]) => ({ id, nome })), itens };
}

export async function criar(corpo) {
  const d = validar(corpo);
  const dup = (await consulta('SELECT id FROM guia_empresas WHERE lower(nome) = lower($1) AND cidade = $2 AND uf = $3', [d.nome, d.cidade, d.uf])).rows[0];
  if (dup) throw new ErroApp(409, 'Esta empresa já está no guia (mesmo nome e cidade).', 'duplicada');
  const { rows } = await consulta(
    `INSERT INTO guia_empresas (nome, tipo, servicos, cidade, uf, endereco, telefone, cnpj, fonte, site, foto, email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [d.nome, d.tipo, d.servicos, d.cidade, d.uf, d.endereco, d.telefone, d.cnpj, d.fonte, d.site, d.foto, d.email]);
  return paraEquipe(rows[0]);
}

export async function editar(id, corpo) {
  const d = validar(corpo);
  const { rows } = await consulta(
    `UPDATE guia_empresas SET nome=$2, tipo=$3, servicos=$4, cidade=$5, uf=$6, endereco=$7, telefone=$8, cnpj=$9, fonte=$10, site=$11, foto=$12, email=$13, atualizado_em=NOW() WHERE id = $1 RETURNING *`,
    [id, d.nome, d.tipo, d.servicos, d.cidade, d.uf, d.endereco, d.telefone, d.cnpj, d.fonte, d.site, d.foto, d.email]);
  if (!rows[0]) throw new ErroApp(404, 'Empresa não encontrada.', 'nao_encontrado');
  return paraEquipe(rows[0]);
}

export async function mostrarOuEsconder(id, visivel) {
  const { rows } = await consulta('UPDATE guia_empresas SET visivel = $2, atualizado_em = NOW() WHERE id = $1 RETURNING *', [id, Boolean(visivel)]);
  if (!rows[0]) throw new ErroApp(404, 'Empresa não encontrada.', 'nao_encontrado');
  return paraEquipe(rows[0]);
}

export async function removerDoGuia(id) {
  const r = await consulta('DELETE FROM guia_empresas WHERE id = $1', [id]);
  if (!r.rowCount) throw new ErroApp(404, 'Empresa não encontrada.', 'nao_encontrado');
  return { ok: true };
}

export async function pedidosAbertos(status = 'aberto') {
  const { rows } = await consulta(
    `SELECT p.id, p.tipo, p.mensagem, p.status, p.criado_em, e.id AS empresa_id, e.nome AS empresa, e.cidade, e.uf, u.nome AS usuario, u.whatsapp
       FROM guia_pedidos p JOIN guia_empresas e ON e.id = p.empresa_id LEFT JOIN usuarios u ON u.id = p.usuario_id
      WHERE p.status = $1 ORDER BY p.criado_em LIMIT 200`, [status === 'resolvido' ? 'resolvido' : 'aberto']);
  const ROTULO = { minha: 'Diz que a empresa é dela', corrigir: 'Quer corrigir os dados', remover: 'Quer remover o cadastro' };
  return { itens: rows.map((p) => ({ id: Number(p.id), tipo: p.tipo, tipoNome: ROTULO[p.tipo], mensagem: p.mensagem, criadoEm: p.criado_em, empresaId: Number(p.empresa_id), empresa: `${p.empresa} (${p.cidade}-${p.uf})`, pessoa: p.usuario ?? '—', whatsapp: p.whatsapp ? `${String(p.whatsapp).slice(2, 4)} ${String(p.whatsapp).slice(4)}` : '' })) };
}

export async function resolverPedido(id) {
  const r = await consulta(`UPDATE guia_pedidos SET status = 'resolvido', resolvido_em = NOW() WHERE id = $1 AND status = 'aberto'`, [id]);
  if (!r.rowCount) throw new ErroApp(404, 'Pedido não encontrado ou já resolvido.', 'nao_encontrado');
  return { ok: true };
}
