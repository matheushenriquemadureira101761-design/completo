// Meus veículos: cadastro único do proprietário, reutilizado em anúncios e solicitações.
import { exigirPerfil } from '../lib/perfil.js';
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { cidadeExiste } from '../lib/validacao.js';
import { coordenadas } from '../lib/distancia.js';
import { agoraLocal } from '../lib/datas.js';
import { TIPOS_VEICULO, CARGAS, STATUS_VEICULO, validarVeiculo } from '../lib/veiculos.js';
import crypto from 'node:crypto';
import { lerImagem } from '../lib/imagem.js';
import { salvarFoto, apagarFoto, urlFoto } from './armazenamento.js';

const MAX_FOTOS = 6;

const NOMES_SEGMENTO = { cargas_gerais: 'Cargas Gerais', agronegocio: 'Agronegócio' };
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const paraTela = (v) => ({
  id: Number(v.id), tipo: v.tipo, tipoNome: TIPOS_VEICULO[v.tipo]?.nome ?? v.tipo, marcaModelo: v.marca_modelo,
  capacidadeKg: v.capacidade_kg, comprimentoM: v.comprimento_m == null ? null : Number(v.comprimento_m),
  larguraM: v.largura_m == null ? null : Number(v.largura_m), alturaM: v.altura_m == null ? null : Number(v.altura_m), eixos: v.eixos ?? null,
  cargas: v.cargas, cargasNomes: v.cargas.map((c) => CARGAS[c]?.nome ?? c),
  segmentos: v.segmentos, segmentosNomes: v.segmentos.map((s) => NOMES_SEGMENTO[s]),
  cidade: v.cidade, uf: v.uf, raioKm: v.raio_km, disponivelEm: v.disponivel_em, indisponiveis: v.indisponiveis, status: v.status,
  ...(v.anuncios !== undefined ? { anuncios: v.anuncios } : {}),
  fotos: v.fotos ?? [],
});

/** Fotos de vários veículos de uma vez: Map(veiculoId → [{ id, url }]). */
export async function fotosDosVeiculos(ids) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const { rows } = await consulta('SELECT id, veiculo_id, arquivo FROM veiculo_fotos WHERE veiculo_id = ANY($1) ORDER BY ordem, id', [ids]);
  for (const f of rows) { const k = String(f.veiculo_id); if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push({ id: Number(f.id), url: urlFoto(f.arquivo) }); }
  return mapa;
}

function erroDeValidacao(r) {
  return new ErroApp(400, r.erro, r.campo, r.precisaConfirmar ? { precisaConfirmar: true, opcoes: r.opcoes } : {});
}

/** Lê e confere a cidade do veículo; sem cidade informada, usa a da pessoa. */
function lerLocal(usuario, d) {
  const cidade = d.cidade ?? usuario.cidade;
  const uf = d.uf ?? usuario.uf;
  if (!cidadeExiste(cidade, uf)) throw new ErroApp(400, 'Escolha a cidade do veículo na lista.', 'cidade');
  const [lat, lng] = coordenadas(cidade, uf);
  const raio = Number(d.raioKm ?? 200);
  if (!Number.isInteger(raio) || raio < 1 || raio > 3000) throw new ErroApp(400, 'O raio de atendimento precisa estar entre 1 e 3.000 km.', 'raio');
  return { cidade, uf, lat, lng, raio_km: raio };
}

export async function meusVeiculos(usuario) {
  const { rows } = await consulta(
    `SELECT v.*, (SELECT COUNT(*)::int FROM anuncios a WHERE a.veiculo_id = v.id AND a.status <> 'removido') AS anuncios
     FROM veiculos v WHERE v.dono_id = $1 AND v.status <> 'removido' ORDER BY v.criado_em DESC`, [usuario.id]);
  const fotos = await fotosDosVeiculos(rows.map((r) => r.id));
  return rows.map((r) => paraTela({ ...r, fotos: fotos.get(String(r.id)) }));
}

export async function criarVeiculo(usuario, entrada) {
  exigirPerfil(usuario, 'oferece');
  const r = validarVeiculo(entrada);
  if (r.erro) throw erroDeValidacao(r);
  const d = r.dados;
  const local = lerLocal(usuario, entrada);
  const { rows } = await consulta(
    `INSERT INTO veiculos (dono_id, tipo, marca_modelo, capacidade_kg, comprimento_m, largura_m, altura_m, cargas, segmentos, cidade, uf, lat, lng, raio_km, eixos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [usuario.id, d.tipo, d.marcaModelo, d.capacidadeKg, d.comprimentoM, d.larguraM, d.alturaM, d.cargas, d.segmentos, local.cidade, local.uf, local.lat, local.lng, local.raio_km, d.eixos]);
  const tela = paraTela(rows[0]);
  tela.anuncioId = await anuncioDoVeiculo(usuario, rows[0], d, local);
  return tela;
}

/**
 * Veículo novo já vira um anúncio de frete (o "cartãozinho" da pessoa): título, o que carrega e a região vêm do veículo.
 * Se não puder (limite do plano Gratuito, texto recusado), o veículo fica cadastrado do mesmo jeito e a pessoa anuncia depois.
 */
async function anuncioDoVeiculo(usuario, v, d, local) {
  if (process.env.ANUNCIO_AUTOMATICO_VEICULO === 'nao') return null; // só os testes antigos desligam
  try {
    const { criarAnuncio } = await import('./anuncios.js');
    const tipoNome = TIPOS_VEICULO[v.tipo]?.nome ?? v.tipo;
    const eixosTxt = v.eixos ? `${v.eixos} eixos` : '';
    const carga = (d.cargas ?? []).map((c) => CARGAS[c]?.nome).filter(Boolean);
    const partes = [`${tipoNome}${eixosTxt ? `, ${eixosTxt}` : ''}${v.capacidade_kg ? ` com capacidade de ${Number(v.capacidade_kg).toLocaleString('pt-BR')} kg` : ''}.`, carga.length ? `Transporta: ${carga.join(', ').toLowerCase()}.` : ''];
    const titulo = `${tipoNome} ${v.marca_modelo}`.slice(0, 80);
    const r = await criarAnuncio(usuario, {
      categoria: 'fretes', veiculoId: v.id, titulo, descricao: partes.filter(Boolean).join(' '), caracteristicas: [tipoNome.slice(0, 40)],
      cidade: local.cidade, uf: local.uf, raioKm: local.raio_km,
    });
    return r.id;
  } catch { return null; }
}

async function doDono(usuario, id) {
  const v = (await consulta('SELECT * FROM veiculos WHERE id = $1', [id])).rows[0];
  if (!v || v.status === 'removido') throw new ErroApp(404, 'Veículo não encontrado.', 'veiculo_inexistente');
  if (String(v.dono_id) !== String(usuario.id)) throw new ErroApp(403, 'Só o dono pode mudar este veículo.', 'nao_e_dono');
  return v;
}

/** Edita dados do veículo. Ao mudar o tipo, a classificação de segmentos é refeita (e confirmada de novo se houver dúvida). */
export async function editarVeiculo(usuario, id, entrada) {
  const atual = await doDono(usuario, id);
  const mudouTipo = entrada.tipo !== undefined && entrada.tipo !== atual.tipo;
  const mesclado = {
    tipo: atual.tipo, marcaModelo: atual.marca_modelo, capacidadeKg: atual.capacidade_kg,
    comprimentoM: atual.comprimento_m, larguraM: atual.largura_m, alturaM: atual.altura_m, eixos: mudouTipo ? null : atual.eixos,
    cargas: mudouTipo ? undefined : atual.cargas, segmentosEscolhidos: mudouTipo ? undefined : atual.segmentos,
    ...entrada,
  };
  const r = validarVeiculo(mesclado);
  if (r.erro) throw erroDeValidacao(r);
  const d = r.dados;
  const local = (entrada.cidade || entrada.uf || entrada.raioKm !== undefined)
    ? lerLocal(usuario, { cidade: atual.cidade, uf: atual.uf, raioKm: atual.raio_km, ...entrada })
    : { cidade: atual.cidade, uf: atual.uf, lat: atual.lat, lng: atual.lng, raio_km: atual.raio_km };
  const { rows } = await consulta(
    `UPDATE veiculos SET tipo=$2, marca_modelo=$3, capacidade_kg=$4, comprimento_m=$5, largura_m=$6, altura_m=$7, cargas=$8, segmentos=$9,
       cidade=$10, uf=$11, lat=$12, lng=$13, raio_km=$14, eixos=$15, atualizado_em=NOW() WHERE id=$1 RETURNING *`,
    [id, d.tipo, d.marcaModelo, d.capacidadeKg, d.comprimentoM, d.larguraM, d.alturaM, d.cargas, d.segmentos, local.cidade, local.uf, local.lat, local.lng, local.raio_km, d.eixos]);
  // Os anúncios que usam o veículo acompanham a nova classificação.
  const seg = d.segmentos.length > 1 ? 'ambos' : d.segmentos[0];
  await consulta('UPDATE anuncios SET segmento = $2, atualizado_em = NOW() WHERE veiculo_id = $1', [id, seg]);
  return paraTela(rows[0]);
}

/** Cada veículo tem a sua disponibilidade, independente dos outros do mesmo dono. */
export async function mudarDisponibilidade(usuario, id, { disponivelEm, indisponiveis }) {
  await doDono(usuario, id);
  const hoje = agoraLocal(usuario.fuso).data;
  if (disponivelEm && !DATA.test(disponivelEm)) throw new ErroApp(400, 'Data de disponibilidade inválida.', 'disponivel_em');
  let bloqueios = null;
  if (indisponiveis !== undefined) {
    if (!Array.isArray(indisponiveis) || indisponiveis.some((x) => !DATA.test(x))) throw new ErroApp(400, 'Datas bloqueadas inválidas.', 'indisponiveis');
    if (indisponiveis.length > 366) throw new ErroApp(400, 'Muitas datas bloqueadas de uma vez.', 'indisponiveis');
    bloqueios = [...new Set(indisponiveis)].filter((x) => x >= hoje).sort(); // datas que já passaram não precisam ficar guardadas
  }
  const { rows } = await consulta(
    `UPDATE veiculos SET disponivel_em = $2, indisponiveis = COALESCE($3, indisponiveis), atualizado_em = NOW() WHERE id = $1 RETURNING *`,
    [id, disponivelEm || null, bloqueios]);
  return paraTela(rows[0]);
}

export async function mudarStatusVeiculo(usuario, id, status) {
  if (!STATUS_VEICULO.includes(status)) throw new ErroApp(400, 'Situação inválida.', 'status');
  await doDono(usuario, id);
  await consulta('UPDATE veiculos SET status = $2, atualizado_em = NOW() WHERE id = $1', [id, status]);
  return { id: Number(id), status };
}

/** Veículo do próprio usuário, ativo, para usar num anúncio. */
export async function veiculoParaAnuncio(usuario, id, categoria) {
  if (categoria !== 'fretes') throw new ErroApp(400, 'Só anúncios de frete usam um veículo cadastrado.', 'veiculo_categoria');
  const v = await doDono(usuario, id);
  if (v.status !== 'ativo') throw new ErroApp(400, 'Este veículo está pausado. Reative-o em "Meus veículos".', 'veiculo_pausado');
  return { id: Number(v.id), segmentos: v.segmentos };
}

// ---------------- Fotos ----------------
export async function adicionarFotoVeiculo(usuario, id, { base64 }) {
  await doDono(usuario, id);
  const total = Number((await consulta('SELECT COUNT(*) FROM veiculo_fotos WHERE veiculo_id = $1', [id])).rows[0].count);
  if (total >= MAX_FOTOS) throw new ErroApp(400, `Cada veículo pode ter até ${MAX_FOTOS} fotos.`, 'muitas_fotos');
  const { buf, ext } = lerImagem(base64);
  const nome = `v${id}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
  await salvarFoto(nome, buf, ext);
  const { rows } = await consulta('INSERT INTO veiculo_fotos (veiculo_id, arquivo, ordem) VALUES ($1, $2, $3) RETURNING id', [id, nome, total]);
  return { id: Number(rows[0].id), url: urlFoto(nome) };
}

export async function removerFotoVeiculo(usuario, id, fotoId) {
  await doDono(usuario, id);
  const r = (await consulta('DELETE FROM veiculo_fotos WHERE id = $1 AND veiculo_id = $2 RETURNING arquivo', [fotoId, id])).rows[0];
  if (r) await apagarFoto(r.arquivo);
  return { ok: true };
}
