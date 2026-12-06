import crypto from 'node:crypto';
import { urlFoto, salvarFoto, apagarFoto } from './armazenamento.js';
import { consulta, transacao } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { cidadeExiste, normalizarTexto } from '../lib/validacao.js';
import { coordenadas, distanciaKm } from '../lib/distancia.js';
import { agoraLocal, somarDias, diferencaDias, formatarDataBR } from '../lib/datas.js';
import { exigirVaga } from './limites.js';
import { ehFavorito } from './conta.js';
import { criarOperacao, estaEncerrado, avaliarOperacao, reputacaoDeContratantes, exigirAgendaLivre } from './operacoes.js';
import { avisarNoPedido, exigirSemContatoPrivado } from './chat.js';
import { enviarMensagem } from './mensagens/index.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { exigirSemContatoNoTexto } from '../lib/contato.js';
import { primeiroNome, planoDo } from './assinaturas.js';
import { podeVerWhatsApp, linhaDoPerfil } from '../lib/planos.js';
import { veiculoParaAnuncio, fotosDosVeiculos } from './veiculos.js';
import { segmentoDoAnuncio, disponivelNaData, aceitaCargas, CARGAS, TIPOS_VEICULO } from '../lib/veiculos.js';
import { interpretarBusca, casarTexto, anuncioNoSegmento, segmentoValido, SEGMENTOS, SEGMENTOS_ANUNCIO } from '../lib/busca.js';
import { idsBloqueados, anunciosDenunciadosPor, haBloqueio } from './moderacao.js';

export const CATEGORIAS = { maquinas: 'Máquinas', implementos: 'Implementos', fretes: 'Fretes', servicos: 'Serviços' };
export const UNIDADES = { hora: '/hora', hectare: '/hectare', km: '/km', dia: '/dia', servico: '/serviço' };
export { PASTA_FOTOS } from './armazenamento.js';
const MAX_FOTOS = 6;
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export const precoTexto = (centavos) => {
  if (centavos == null) return 'Sob consulta';
  const v = centavos / 100;
  return 'R$ ' + (Number.isInteger(v) ? v.toLocaleString('pt-BR') : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
};

function diaDaSemana(data) {
  const [y, m, d] = data.split('-').map(Number);
  return DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** "Disponível hoje" / "Disponível amanhã" / "A partir de qui, 08/10" — no fuso de quem está vendo. */
export function disponibilidadeTexto(disponivelEm, hoje) {
  if (!disponivelEm || disponivelEm <= hoje) return 'Disponível hoje';
  if (disponivelEm === somarDias(hoje, 1)) return 'Disponível amanhã';
  return `A partir de ${diaDaSemana(disponivelEm)}, ${formatarDataBR(disponivelEm, false)}`;
}

// ---------------- Validação do anúncio ----------------
function validarDados(d, parcial = false) {
  const erro = (m, c) => { throw new ErroApp(400, m, c); };
  const out = {};
  if (!parcial || d.categoria !== undefined) { if (!CATEGORIAS[d.categoria]) erro('Escolha a categoria do anúncio.', 'categoria'); out.categoria = d.categoria; }
  if (!parcial || d.segmento !== undefined) {
    // Máquinas e implementos são sempre do Agronegócio. Fretes e serviços: o dono escolhe (sem escolha, serve aos dois, como os anúncios antigos).
    const cat = out.categoria ?? d.categoria;
    if (d.segmento != null && d.segmento !== '' && !SEGMENTOS_ANUNCIO.includes(d.segmento)) erro('Escolha Cargas Gerais, Agronegócio ou os dois.', 'segmento');
    if (cat === 'maquinas' || cat === 'implementos') {
      if (d.segmento && d.segmento !== 'agronegocio') erro('Máquinas e implementos ficam no segmento Agronegócio.', 'segmento');
      out.segmento = 'agronegocio';
    } else if (d.segmento || !parcial) out.segmento = d.segmento || 'ambos';
  }
  if (!parcial || d.titulo !== undefined) {
    const t = String(d.titulo ?? '').trim().replace(/\s+/g, ' ');
    if (t.length < 5) erro('O título precisa ter pelo menos 5 letras. Ex.: "Trator 110 cv com operador".', 'titulo');
    if (t.length > 80) erro('O título pode ter no máximo 80 letras.', 'titulo');
    out.titulo = t;
  }
  if (!parcial || d.descricao !== undefined) {
    const t = String(d.descricao ?? '').trim();
    if (t.length > 1500) erro('A descrição pode ter no máximo 1.500 letras.', 'descricao');
    out.descricao = t;
  }
  if (!parcial || d.precoCentavos !== undefined || d.unidade !== undefined) {
    if (d.precoCentavos == null || d.precoCentavos === '') { out.preco_centavos = null; out.unidade = null; }
    else {
      const c = Number(d.precoCentavos);
      if (!Number.isInteger(c) || c <= 0 || c > 100000000) erro('Confira o preço.', 'preco');
      if (!UNIDADES[d.unidade]) erro('Escolha se o preço é por hora, hectare, km, dia ou serviço.', 'unidade');
      out.preco_centavos = c; out.unidade = d.unidade;
    }
  }
  if (!parcial || d.caracteristicas !== undefined) {
    const lista = Array.isArray(d.caracteristicas) ? d.caracteristicas : [];
    const limpa = [...new Set(lista.map((x) => String(x).trim().replace(/\s+/g, ' ')).filter(Boolean))];
    if (limpa.length > 10) erro('Escolha no máximo 10 características.', 'caracteristicas');
    if (limpa.some((x) => x.length > 40)) erro('Cada característica pode ter no máximo 40 letras.', 'caracteristicas');
    out.caracteristicas = limpa;
  }
  // Filtro de conteúdo (exigência das lojas): barra palavrões e ofensas no texto do anúncio.
  if ([out.titulo, out.descricao, ...(out.caracteristicas || [])].some((t) => t && temPalavraProibida(t))) {
    erro('O anúncio tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');
  }
  // Telefone, e-mail, link ou rede social no texto do anúncio faria o papel do WhatsApp do Plano Básico de graça: barra aqui.
  exigirSemContatoNoTexto(out.titulo, out.descricao, ...(out.caracteristicas || []));
  if (!parcial || d.cidade !== undefined || d.uf !== undefined) {
    if (!cidadeExiste(d.cidade, d.uf)) erro('Escolha a cidade do anúncio na lista.', 'cidade');
    const [lat, lng] = coordenadas(d.cidade, d.uf);
    Object.assign(out, { cidade: d.cidade, uf: d.uf, lat, lng });
  }
  if (!parcial || d.raioKm !== undefined) {
    const r = Number(d.raioKm ?? 100);
    if (!Number.isInteger(r) || r < 1 || r > 2000) erro('O raio de atendimento precisa estar entre 1 e 2.000 km.', 'raio');
    out.raio_km = r;
  }
  if (!parcial || d.disponivelEm !== undefined) {
    if (d.disponivelEm && !/^\d{4}-\d{2}-\d{2}$/.test(d.disponivelEm)) erro('Data de disponibilidade inválida.', 'disponivel_em');
    out.disponivel_em = d.disponivelEm || null;
  }
  return out;
}

// ---------------- Leitura ----------------
async function reputacao(ids) {
  if (!ids.length) return new Map();
  const r = await consulta(`SELECT fornecedor_id, ROUND(AVG(nota)::numeric, 1) AS media, COUNT(*)::int AS total FROM avaliacoes WHERE fornecedor_id = ANY($1) GROUP BY fornecedor_id`, [ids]);
  return new Map(r.rows.map((x) => [String(x.fornecedor_id), { media: Number(x.media), total: x.total }]));
}

const fotoUrl = urlFoto;
const iniciais = (nome) => String(nome).trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

function resumo(a, usuario, hoje, rep) {
  const r = rep.get(String(a.fornecedor_id));
  return {
    id: Number(a.id), categoria: a.categoria, categoriaNome: CATEGORIAS[a.categoria], titulo: a.titulo,
    preco: precoTexto(a.preco_centavos), unidade: a.unidade ? UNIDADES[a.unidade] : '', precoCentavos: a.preco_centavos, unidadeCodigo: a.unidade,
    cidade: a.cidade, uf: a.uf, distanciaKm: distanciaKm(usuario.cidade, usuario.uf, a.cidade, a.uf),
    disponibilidade: disponibilidadeTexto(a.disponivel_em, hoje), disponivelEm: a.disponivel_em,
    lat: a.lat != null ? Number(a.lat) : null, lng: a.lng != null ? Number(a.lng) : null, // posição da cidade do anúncio (para o mapa da busca)
    foto: a.foto ? fotoUrl(a.foto) : null, nota: r?.media ?? null, avaliacoes: r?.total ?? 0,
    meu: String(a.fornecedor_id) === String(usuario.id), status: a.status,
    fornecedorNome: a.fornecedor_empresa || a.fornecedor_nome || null, fornecedorLogo: a.fornecedor_logo ? fotoUrl(a.fornecedor_logo) : null,
  };
}

/**
 * Lista anúncios ativos perto da pessoa.
 * Filtros: categoria, segmento (cargas_gerais | agronegocio; vazio = pesquisar tudo), q (frase em linguagem comum), raio (km),
 * origemCidade/origemUf e destinoCidade/destinoUf (frete), desvioKm (quanto o prestador pode sair da rota), ordem.
 * A frase também é lida: "transportar soja de Água Boa" vira palavra "soja" + origem Água Boa + categoria Fretes.
 */
export async function listarAnuncios(usuario, { categoria, segmento, q, raio = 150, ordem = 'distancia', pagina = 1, origemCidade, origemUf, destinoCidade, destinoUf, desvioKm, data, carga } = {}) {
  const seg = segmentoValido(segmento);
  const dataValida = /^\d{4}-\d{2}-\d{2}$/.test(data ?? '') ? data : null; // dia do serviço: veículos ocupados nesse dia ficam de fora
  const interp = interpretarBusca(q ?? '', { ufDaPessoa: usuario.uf });
  if (CARGAS[carga] && !interp.cargas.includes(carga)) interp.cargas.push(carga); // carga escolhida numa lista (pedido) vale como a citada na frase
  const cidadeInformada = (c, u) => (c && u && cidadeExiste(c, u) ? { nome: c, uf: u } : null);
  const origem = cidadeInformada(origemCidade, origemUf) ?? interp.origem;
  const destino = cidadeInformada(destinoCidade, destinoUf) ?? interp.destino;
  const cat = categoria && CATEGORIAS[categoria] ? categoria : interp.categoriaSugerida;
  const desvio = Math.min(Math.max(Number(desvioKm) || 0, 0), 2000);
  // Ponto de referência: a origem da carga (quando há) ou a cidade da pessoa.
  const ref = origem ? { cidade: origem.nome, uf: origem.uf } : { cidade: usuario.cidade, uf: usuario.uf };
  const raioKm = Math.min(Math.max(Math.max(Number(raio) || 150, desvio), 5), 3000);
  const [lat, lng] = coordenadas(ref.cidade, ref.uf) ?? [0, 0];
  const dLat = raioKm / 111;
  const dLng = raioKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  const valores = [lat - dLat, lat + dLat, lng - dLng, lng + dLng];
  let filtro = '';
  if (cat) { valores.push(cat); filtro += ` AND a.categoria = $${valores.length}`; }
  if (seg) { valores.push(seg); filtro += ` AND a.segmento IN ($${valores.length}, 'ambos')`; }
  const { rows } = await consulta(
    `SELECT a.*, (SELECT arquivo FROM anuncio_fotos f WHERE f.anuncio_id = a.id ORDER BY ordem, id LIMIT 1) AS foto,
            u.nome AS fornecedor_nome, u.nome_empresa AS fornecedor_empresa, u.logo AS fornecedor_logo,
            v.status AS v_status, v.cargas AS v_cargas, v.disponivel_em AS v_disponivel_em, v.indisponiveis AS v_indisponiveis
     FROM anuncios a JOIN usuarios u ON u.id = a.fornecedor_id LEFT JOIN veiculos v ON v.id = a.veiculo_id
     WHERE a.status = 'ativo' AND NOT a.em_analise AND u.suspenso_em IS NULL AND a.lat BETWEEN $1 AND $2 AND a.lng BETWEEN $3 AND $4${filtro}`, valores);
  const hoje = agoraLocal(usuario.fuso).data;
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const denunciados = new Set(await anunciosDenunciadosPor(usuario.id));
  const pontuados = [];
  for (const a of rows) {
    if (bloqueados.has(String(a.fornecedor_id)) || denunciados.has(String(a.id))) continue;
    if (!anuncioNoSegmento(a.segmento, seg)) continue;
    // Anúncio com veículo cadastrado: o veículo precisa estar ativo, aceitar a carga citada e estar livre na data pedida.
    if (a.veiculo_id) {
      const v = { status: a.v_status, cargas: a.v_cargas, disponivelEm: a.v_disponivel_em, indisponiveis: a.v_indisponiveis };
      if (v.status !== 'ativo' || !aceitaCargas(v, interp.cargas)) continue;
      if (dataValida && !disponivelNaData(v, dataValida)) continue;
    }
    const texto = normalizarTexto(`${a.titulo} ${a.descricao} ${a.caracteristicas.join(' ')} ${CATEGORIAS[a.categoria]} ${a.cidade}`);
    const { casa, exatas } = casarTexto(texto, a.veiculo_id ? interp.gruposSemCarga : interp.grupos);
    if (!casa) continue;
    // Compatibilidade: palavras que a pessoa digitou, segmento que a frase sugere, disponibilidade e rota que o prestador alcança.
    let pontos = exatas * 10;
    if (!seg && interp.segmentoSugerido && anuncioNoSegmento(a.segmento, interp.segmentoSugerido)) pontos += 5;
    if (destino) {
      const ate = distanciaKm(a.cidade, a.uf, destino.nome, destino.uf);
      if (ate != null && ate <= a.raio_km) pontos += 3;
    }
    pontuados.push({ a, pontos });
  }
  const rep = await reputacao([...new Set(pontuados.map(({ a }) => a.fornecedor_id))]);
  const daRef = { ...usuario, cidade: ref.cidade, uf: ref.uf };
  const lista = pontuados.map(({ a, pontos }) => ({ ...resumo(a, daRef, hoje, rep), segmento: a.segmento, _criado: a.criado_em, _pontos: pontos }))
    .filter((a) => a.distanciaKm == null || a.distanciaKm <= raioKm);
  // Ordem: compatibilidade com a busca → região (mais perto) → disponibilidade (livre antes de "a partir de") → mais recente.
  const livreHoje = (x) => (!x.disponivelEm || x.disponivelEm <= hoje ? 0 : 1);
  const porDistancia = (a, b) => (a.distanciaKm ?? 1e9) - (b.distanciaKm ?? 1e9) || livreHoje(a) - livreHoje(b) || b._criado - a._criado;
  lista.sort(ordem === 'recentes' ? (a, b) => b._criado - a._criado : (a, b) => b._pontos - a._pontos || porDistancia(a, b));
  const porPagina = 30;
  const p = Math.max(1, Number(pagina) || 1);
  return {
    total: lista.length, raioKm,
    interpretado: { origem, destino, cargas: interp.cargas, categoria: cat ?? null, segmento: seg, segmentoNome: seg ? SEGMENTOS[seg] : 'Pesquisar tudo' },
    itens: lista.slice((p - 1) * porPagina, p * porPagina).map(({ _criado, _pontos, ...x }) => x),
  };
}

export async function obterAnuncio(usuario, id) {
  const a = (await consulta(`SELECT a.*, u.nome AS fornecedor_nome, u.nome_empresa AS fornecedor_empresa, u.logo AS fornecedor_logo, u.profissao AS fornecedor_profissao, u.criado_em AS fornecedor_desde, (u.verificado_em IS NOT NULL) AS fornecedor_verificado FROM anuncios a JOIN usuarios u ON u.id = a.fornecedor_id WHERE a.id = $1`, [id])).rows[0];
  const dono = a && String(a.fornecedor_id) === String(usuario.id);
  if (!a || a.status === 'removido' || (!dono && (a.status === 'pausado' || a.em_analise))) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (!dono && await haBloqueio(usuario.id, a.fornecedor_id)) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (!dono && (await anunciosDenunciadosPor(usuario.id)).includes(String(a.id))) throw new ErroApp(404, 'Você denunciou este anúncio. Nossa equipe está analisando.', 'anuncio_denunciado');
  const fotos = (await consulta('SELECT id, arquivo FROM anuncio_fotos WHERE anuncio_id = $1 ORDER BY ordem, id', [id])).rows;
  // Veículo cadastrado (dados públicos): o app mostra só as cargas que ele aceita, para ninguém pedir o que não dá.
  const veic = a.veiculo_id ? (await consulta('SELECT tipo, marca_modelo, capacidade_kg, cargas, segmentos, status FROM veiculos WHERE id = $1', [a.veiculo_id])).rows[0] : null;
  const hoje = agoraLocal(usuario.fuso).data;
  const rep = await reputacao([a.fornecedor_id]);
  const comentarios = await comentariosDoFornecedor(a.fornecedor_id, usuario.id);
  return {
    ...resumo({ ...a, foto: fotos[0]?.arquivo }, usuario, hoje, rep),
    favorito: await ehFavorito(usuario.id, id),
    comentarios,
    whatsappLiberado: podeVerWhatsApp(await planoDo(usuario)), // o app só usa isto para mostrar o botão certo; quem decide é /contato
    veiculo: veic ? { tipo: veic.tipo, tipoNome: TIPOS_VEICULO[veic.tipo]?.nome ?? veic.tipo, marcaModelo: veic.marca_modelo, capacidadeKg: veic.capacidade_kg, cargas: veic.cargas, ativo: veic.status === 'ativo', fotos: (await fotosDosVeiculos([a.veiculo_id])).get(String(a.veiculo_id)) ?? [] } : null,
    descricao: a.descricao, caracteristicas: a.caracteristicas, raioKm: a.raio_km, segmento: a.segmento, veiculoId: a.veiculo_id ? Number(a.veiculo_id) : null, emAnalise: dono ? a.em_analise : undefined,
    fotos: fotos.map((f) => ({ id: Number(f.id), url: fotoUrl(f.arquivo) })),
    fornecedor: {
      // Nome profissional sempre visível, inclusive no plano gratuito: "Marta Silva — Transportadora — Nova Xavantina-MT". CPF nunca sai daqui.
      verificado: Boolean(a.fornecedor_verificado),
      id: Number(a.fornecedor_id), nome: a.fornecedor_empresa || a.fornecedor_nome, empresa: Boolean(a.fornecedor_empresa), logo: a.fornecedor_logo ? fotoUrl(a.fornecedor_logo) : null, profissao: a.fornecedor_profissao ?? null,
      linha: linhaDoPerfil({ nome: a.fornecedor_empresa || a.fornecedor_nome, profissao: a.fornecedor_profissao, cidade: a.cidade, uf: a.uf }),
      iniciais: iniciais(a.fornecedor_empresa || a.fornecedor_nome), whatsappConfirmado: true,
      desde: new Date(a.fornecedor_desde).getFullYear(), nota: rep.get(String(a.fornecedor_id))?.media ?? null, avaliacoes: rep.get(String(a.fornecedor_id))?.total ?? 0,
    },
  };
}

export async function meusAnuncios(usuario) {
  const { rows } = await consulta(
    `SELECT a.*, (SELECT arquivo FROM anuncio_fotos f WHERE f.anuncio_id = a.id ORDER BY ordem, id LIMIT 1) AS foto,
            (SELECT COUNT(*)::int FROM orcamentos o WHERE o.anuncio_id = a.id) AS pedidos
     FROM anuncios a WHERE a.fornecedor_id = $1 AND a.status <> 'removido' ORDER BY a.criado_em DESC`, [usuario.id]);
  const hoje = agoraLocal(usuario.fuso).data;
  const rep = await reputacao([usuario.id]);
  return rows.map((a) => ({ ...resumo(a, usuario, hoje, rep), pedidos: a.pedidos, emAnalise: a.em_analise }));
}

// ---------------- Escrita ----------------
export async function criarAnuncio(usuario, dados) {
  const d = validarDados(dados);
  // Anúncio de frete com veículo cadastrado: o segmento vem do veículo (ele já foi classificado e confirmado pelo dono).
  if (dados.veiculoId) {
    const v = await veiculoParaAnuncio(usuario, dados.veiculoId, d.categoria);
    d.veiculo_id = v.id;
    d.segmento = segmentoDoAnuncio(v.segmentos);
  }
  return transacao(async (db) => {
    await exigirVaga(usuario, 'ofertasAtivas', db); // plano Gratuito: até 3 ofertas ativas
    if (!usuario.fornecedor) await db.query('UPDATE usuarios SET fornecedor = TRUE WHERE id = $1', [usuario.id]); // a mesma conta ganha o perfil de fornecedor
    const { rows } = await db.query(
      `INSERT INTO anuncios (fornecedor_id, categoria, titulo, descricao, preco_centavos, unidade, caracteristicas, cidade, uf, lat, lng, raio_km, disponivel_em, segmento, veiculo_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [usuario.id, d.categoria, d.titulo, d.descricao, d.preco_centavos, d.unidade, d.caracteristicas, d.cidade, d.uf, d.lat, d.lng, d.raio_km, d.disponivel_em, d.segmento, d.veiculo_id ?? null]);
    return { id: Number(rows[0].id) };
  });
}

async function doFornecedor(usuario, id) {
  const a = (await consulta('SELECT * FROM anuncios WHERE id = $1', [id])).rows[0];
  if (!a || a.status === 'removido') throw new ErroApp(404, 'Anúncio não encontrado.', 'anuncio_inexistente');
  if (String(a.fornecedor_id) !== String(usuario.id)) throw new ErroApp(403, 'Só quem publicou pode mudar este anúncio.', 'nao_e_dono');
  return a;
}

export async function editarAnuncio(usuario, id, dados) {
  const atual = await doFornecedor(usuario, id);
  const d = validarDados(dados, true);
  if (dados.veiculoId !== undefined) {
    if (dados.veiculoId === null) d.veiculo_id = null; // soltar o veículo; o segmento continua como está
    else {
      const v = await veiculoParaAnuncio(usuario, dados.veiculoId, d.categoria ?? atual.categoria);
      d.veiculo_id = v.id;
      d.segmento = segmentoDoAnuncio(v.segmentos);
    }
  }
  const campos = Object.keys(d);
  if (!campos.length) return { id: Number(id) };
  await consulta(`UPDATE anuncios SET ${campos.map((c, i) => `${c} = $${i + 2}`).join(', ')}, atualizado_em = NOW() WHERE id = $1`, [id, ...campos.map((c) => d[c])]);
  return { id: Number(id) };
}

export async function mudarStatusAnuncio(usuario, id, status) {
  if (!['ativo', 'pausado', 'removido'].includes(status)) throw new ErroApp(400, 'Situação inválida.', 'status');
  const atual = await doFornecedor(usuario, id);
  // Voltar a "ativo" ocupa uma vaga de novo; pausar ou remover libera (o histórico fica guardado).
  if (status === 'ativo' && atual.status !== 'ativo') await exigirVaga(usuario, 'ofertasAtivas');
  await consulta('UPDATE anuncios SET status = $2, atualizado_em = NOW() WHERE id = $1', [id, status]);
  return { id: Number(id), status };
}

/** Recebe a foto em base64 (o app já manda redimensionada) e confere se é mesmo uma imagem. */
export async function adicionarFoto(usuario, id, { base64 }) {
  await doFornecedor(usuario, id);
  const total = Number((await consulta('SELECT COUNT(*) FROM anuncio_fotos WHERE anuncio_id = $1', [id])).rows[0].count);
  if (total >= MAX_FOTOS) throw new ErroApp(400, `Cada anúncio pode ter até ${MAX_FOTOS} fotos.`, 'muitas_fotos');
  const limpo = String(base64 ?? '').replace(/^data:image\/[a-z]+;base64,/, '');
  const buf = Buffer.from(limpo, 'base64');
  if (buf.length < 100) throw new ErroApp(400, 'Foto vazia ou inválida.', 'foto_invalida');
  if (buf.length > 3 * 1024 * 1024) throw new ErroApp(400, 'Foto grande demais (máximo 3 MB).', 'foto_grande');
  let ext = null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
  else if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
  else if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') ext = 'webp';
  if (!ext) throw new ErroApp(400, 'Envie uma foto em JPG, PNG ou WEBP.', 'foto_formato');
  const nome = `${id}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
  await salvarFoto(nome, buf, ext);
  const { rows } = await consulta('INSERT INTO anuncio_fotos (anuncio_id, arquivo, ordem) VALUES ($1, $2, $3) RETURNING id', [id, nome, total]);
  return { id: Number(rows[0].id), url: fotoUrl(nome) };
}

export async function removerFoto(usuario, id, fotoId) {
  await doFornecedor(usuario, id);
  const r = (await consulta('DELETE FROM anuncio_fotos WHERE id = $1 AND anuncio_id = $2 RETURNING arquivo', [fotoId, id])).rows[0];
  if (r) await apagarFoto(r.arquivo);
  return { ok: true };
}

// ---------------- Orçamentos e contato ----------------
function lugarValido(cidade, uf, qual) {
  if (!cidade && !uf) return null;
  if (!cidadeExiste(cidade, uf)) throw new ErroApp(400, `Escolha a cidade de ${qual} na lista.`, qual);
  return { cidade, uf };
}

/** Primeira data livre do veículo a partir de `de` (olha até 90 dias à frente). */
export function proximaDataLivre(v, de, ate = de) {
  for (let i = 0; i < 90; i++) {
    const inicio = somarDias(de, i);
    const fim = somarDias(inicio, diferencaDias(de, ate));
    let livre = true;
    for (let d = inicio; d <= fim; d = somarDias(d, 1)) if (!disponivelNaData(v, d)) { livre = false; break; }
    if (livre) return inicio;
  }
  return null;
}

/**
 * Pedido objetivo ao fornecedor: origem, destino, data (ou período) e tipo de carga, sem texto obrigatório.
 * Num anúncio com veículo cadastrado, antes de enviar o servidor confere se o veículo está ativo, aceita a carga e está livre nas datas.
 * Se não der, devolve 409 com a próxima data livre e outros anúncios compatíveis.
 */
export async function pedirOrcamento(usuario, anuncioId, { mensagem = '', dataDesejada = null, dataFim = null, origemCidade, origemUf, destinoCidade, destinoUf, carga = null } = {}) {
  const a = (await consulta(`SELECT id, titulo, fornecedor_id, categoria, veiculo_id FROM anuncios WHERE id = $1 AND status = 'ativo'`, [anuncioId])).rows[0];
  if (!a) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (String(a.fornecedor_id) === String(usuario.id)) throw new ErroApp(400, 'Este anúncio é seu.', 'proprio_anuncio');
  if (await haBloqueio(usuario.id, a.fornecedor_id)) throw new ErroApp(403, 'Não é possível pedir orçamento para este anúncio.', 'bloqueado');
  if (dataDesejada && !/^\d{4}-\d{2}-\d{2}$/.test(dataDesejada)) throw new ErroApp(400, 'Data inválida.', 'data');
  if (dataFim && !/^\d{4}-\d{2}-\d{2}$/.test(dataFim)) throw new ErroApp(400, 'Data final inválida.', 'data_fim');
  const hoje = agoraLocal(usuario.fuso).data;
  if (dataDesejada && dataDesejada < hoje) throw new ErroApp(400, 'Escolha uma data de hoje em diante.', 'data');
  if (dataFim && (!dataDesejada || dataFim < dataDesejada)) throw new ErroApp(400, 'A data final precisa ser depois da data inicial.', 'data_fim');
  if (dataFim && diferencaDias(dataDesejada, dataFim) > 59) throw new ErroApp(400, 'O período pode ter no máximo 60 dias.', 'data_fim');
  if (carga && !CARGAS[carga]) throw new ErroApp(400, 'Escolha o tipo de carga na lista.', 'carga');
  const origem = lugarValido(origemCidade, origemUf, 'origem');
  const destino = lugarValido(destinoCidade, destinoUf, 'destino');
  const msg = String(mensagem ?? '').trim().slice(0, 800);
  if (msg && temPalavraProibida(msg)) throw new ErroApp(400, 'A mensagem tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');
  await exigirSemContatoPrivado(usuario, a.fornecedor_id, msg);

  if (a.veiculo_id) {
    const row = (await consulta('SELECT * FROM veiculos WHERE id = $1', [a.veiculo_id])).rows[0];
    const v = { status: row.status, cargas: row.cargas, disponivelEm: row.disponivel_em, indisponiveis: row.indisponiveis };
    if (!carga) throw new ErroApp(400, 'Escolha o que vai ser transportado.', 'carga');
    const alternativas = async () => {
      const r = await listarAnuncios(usuario, { categoria: 'fretes', carga, data: dataDesejada ?? undefined, origemCidade: origem?.cidade, origemUf: origem?.uf, raio: 300 });
      return r.itens.filter((i) => i.id !== Number(a.id)).slice(0, 3)
        .map((i) => ({ id: i.id, titulo: i.titulo, cidade: i.cidade, uf: i.uf, distanciaKm: i.distanciaKm, preco: i.preco, unidade: i.unidade }));
    };
    if (v.status !== 'ativo') throw new ErroApp(409, 'Este veículo não está disponível no momento.', 'indisponivel', { alternativas: await alternativas() });
    if (!aceitaCargas(v, [carga])) throw new ErroApp(409, `Este veículo não transporta ${CARGAS[carga].nome.toLowerCase()}. Veja outras opções.`, 'carga_incompativel', { alternativas: await alternativas() });
    const dias = [];
    if (dataDesejada) for (let d = dataDesejada; d <= (dataFim || dataDesejada); d = somarDias(d, 1)) dias.push(d);
    const ocupado = dias.find((d) => !disponivelNaData(v, d));
    if (ocupado) {
      const proxima = proximaDataLivre(v, dataDesejada, dataFim || dataDesejada);
      throw new ErroApp(409, proxima ? `Este veículo não está livre em ${formatarDataBR(ocupado, false)}. A próxima data livre é ${formatarDataBR(proxima, false)}.` : `Este veículo não está livre em ${formatarDataBR(ocupado, false)}.`,
        'indisponivel', { proximaDataLivre: proxima, alternativas: await alternativas() });
    }
  }

  const id = await transacao(async (db) => {
    const aberto = (await db.query(`SELECT id FROM orcamentos WHERE anuncio_id = $1 AND contratante_id = $2 AND status = 'enviado' AND criado_em > NOW() - INTERVAL '1 day'`, [anuncioId, usuario.id])).rows[0];
    if (aberto) throw new ErroApp(409, 'Você já pediu orçamento para este anúncio hoje. Quem oferece vai responder pelo app.', 'orcamento_repetido');
    if (a.categoria === 'fretes') await exigirVaga(usuario, 'pedidosAtivos', db);
    const { rows } = await db.query(
      `INSERT INTO orcamentos (anuncio_id, contratante_id, fornecedor_id, mensagem, data_desejada, data_fim, origem_cidade, origem_uf, destino_cidade, destino_uf, carga, veiculo_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [anuncioId, usuario.id, a.fornecedor_id, msg, dataDesejada, dataFim || null, origem?.cidade ?? null, origem?.uf ?? null, destino?.cidade ?? null, destino?.uf ?? null, carga, a.veiculo_id ?? null]);
    return rows[0].id;
  });
  const fornecedor = (await consulta('SELECT * FROM usuarios WHERE id = $1', [a.fornecedor_id])).rows[0];
  const quando = dataDesejada ? `para ${diaDaSemana(dataDesejada)}, ${formatarDataBR(dataDesejada, false)}` : 'sem data definida';
  await enviarMensagem({ usuario: fornecedor, tipo: 'novo_orcamento', chave: `orcamento:${id}`,
    vars: { nome: primeiroNome(fornecedor.nome), titulo: a.titulo, quando, contratante: primeiroNome(usuario.nome) } });
  // O pedido já abre a conversa do chat, com um aviso do sistema (o fornecedor também recebe notificação no app).
  await avisarNoPedido(id, {
    corpo: `${primeiroNome(usuario.nome)} fez um pedido${carga ? ` de ${CARGAS[carga].nome.toLowerCase()}` : ''}${dataDesejada ? ` para ${formatarDataBR(dataDesejada, false)}` : ''}.`,
    paraContratante: false, titulo: 'Novo pedido',
  });
  return { id: Number(id) };
}

/** Entrega o link do WhatsApp do fornecedor só quando a pessoa pede o contato (e registra). */
export async function contatoWhatsApp(usuario, anuncioId) {
  // A regra é daqui, não do botão do app: sem o Plano Básico (ou superior) o número nunca sai do servidor.
  if (!podeVerWhatsApp(await planoDo(usuario))) throw new ErroApp(403, 'O WhatsApp do anunciante é liberado a partir do Plano Básico. Enquanto isso, peça um orçamento pelo app.', 'plano_whatsapp');
  const a = (await consulta(`SELECT a.titulo, a.fornecedor_id, u.whatsapp FROM anuncios a JOIN usuarios u ON u.id = a.fornecedor_id WHERE a.id = $1 AND a.status = 'ativo'`, [anuncioId])).rows[0];
  if (!a) throw new ErroApp(404, 'Este anúncio não está mais disponível.', 'anuncio_inexistente');
  if (await haBloqueio(usuario.id, a.fornecedor_id)) throw new ErroApp(403, 'Não é possível falar com quem oferece este anúncio.', 'bloqueado');
  await consulta('INSERT INTO contatos (anuncio_id, contratante_id) VALUES ($1, $2)', [anuncioId, usuario.id]);
  const texto = `Olá! Vi o seu anúncio "${a.titulo}" na AGROVINC e gostaria de mais informações.`;
  return { link: `https://wa.me/${a.whatsapp}?text=${encodeURIComponent(texto)}` };
}

const STATUS_ORC = { enviado: 'Enviado', respondido: 'Respondido', proposta: 'Proposta enviada', fechado: 'Fechado', recusado: 'Recusado', cancelado: 'Cancelado' };

export async function listarOrcamentos(usuario, papel) {
  const campo = papel === 'recebidos' ? 'o.fornecedor_id' : 'o.contratante_id';
  const outro = papel === 'recebidos' ? 'o.contratante_id' : 'o.fornecedor_id';
  const { rows } = await consulta(
    `SELECT o.*, a.titulo, a.categoria, u.nome AS outro_nome, u.whatsapp AS outro_whatsapp, av.nota AS nota_dada,
            op.id AS operacao_id, op.estado AS operacao_estado
     FROM orcamentos o JOIN anuncios a ON a.id = o.anuncio_id JOIN usuarios u ON u.id = ${outro}
     LEFT JOIN avaliacoes av ON av.orcamento_id = o.id LEFT JOIN operacoes op ON op.orcamento_id = o.id
     WHERE ${campo} = $1 ORDER BY o.criado_em DESC LIMIT 100`, [usuario.id]);
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const whatsappLiberado = podeVerWhatsApp(await planoDo(usuario));
  const repContratantes = papel === 'recebidos' ? await reputacaoDeContratantes([...new Set(rows.map((r) => r.contratante_id))]) : new Map();
  return rows.filter((o) => !bloqueados.has(String(papel === 'recebidos' ? o.contratante_id : o.fornecedor_id))).map((o) => ({
    id: Number(o.id), anuncioId: Number(o.anuncio_id), titulo: o.titulo, categoria: o.categoria, mensagem: o.mensagem,
    dataDesejada: o.data_desejada, dataFim: o.data_fim,
    quando: o.data_desejada ? `${diaDaSemana(o.data_desejada)}, ${formatarDataBR(o.data_desejada, false)}${o.data_fim ? ` até ${formatarDataBR(o.data_fim, false)}` : ''}` : 'Sem data definida',
    origem: o.origem_cidade ? `${o.origem_cidade} - ${o.origem_uf}` : null, destino: o.destino_cidade ? `${o.destino_cidade} - ${o.destino_uf}` : null,
    carga: o.carga, cargaNome: o.carga ? CARGAS[o.carga]?.nome ?? o.carga : null,
    proposta: o.proposta_centavos ? { valorCentavos: o.proposta_centavos, valor: precoTexto(o.proposta_centavos), mensagem: o.proposta_mensagem } : null,
    podeAceitarProposta: papel === 'enviados' && o.status === 'proposta',
    podeFazerProposta: papel === 'recebidos' && ['enviado', 'respondido', 'proposta'].includes(o.status),
    status: o.status, statusNome: STATUS_ORC[o.status], criadoEm: o.criado_em, outroNome: o.outro_nome,
    outroId: Number(papel === 'recebidos' ? o.contratante_id : o.fornecedor_id), // para poder bloquear a pessoa
    notaDada: o.nota_dada ?? null,
    podeAvaliar: papel === 'enviados' && o.status === 'fechado' && o.nota_dada == null && o.operacao_estado === 'concluido',
    outraReputacao: papel === 'recebidos' ? repContratantes.get(String(o.contratante_id)) ?? null : undefined, // nota de quem pediu, dada por outros prestadores
    operacaoId: o.operacao_id ? Number(o.operacao_id) : null, operacaoEstado: o.operacao_estado ?? null,
    // Quem recebeu o pedido pode chamar quem pediu no WhatsApp (o pedido já é o consentimento do contato).
    whatsappLiberado: papel === 'recebidos' ? whatsappLiberado : undefined,
    whatsapp: papel === 'recebidos' && whatsappLiberado ? `https://wa.me/${o.outro_whatsapp}?text=${encodeURIComponent(`Olá, ${primeiroNome(o.outro_nome)}! Recebi seu pedido de orçamento na AGROVINC para "${o.titulo}".`)}` : null,
  }));
}

export async function mudarStatusOrcamento(usuario, id, status) {
  const o = (await consulta('SELECT * FROM orcamentos WHERE id = $1', [id])).rows[0];
  if (!o) throw new ErroApp(404, 'Pedido não encontrado.', 'orcamento_inexistente');
  const souFornecedor = String(o.fornecedor_id) === String(usuario.id);
  const souContratante = String(o.contratante_id) === String(usuario.id);
  const permitido = (souFornecedor && ['respondido', 'fechado', 'recusado'].includes(status)) || (souContratante && ['cancelado', 'fechado'].includes(status));
  if (!permitido) throw new ErroApp(403, 'Você não pode mudar este pedido para essa situação.', 'status_orcamento');
  // Pedido encerrado fica como está (é histórico); e quem fez uma proposta não a "desfaz" voltando para "respondido".
  if (estaEncerrado(o.status)) throw new ErroApp(409, 'Este pedido já foi encerrado.', 'orcamento_encerrado');
  if (o.status === 'proposta' && status === 'respondido') throw new ErroApp(409, 'Já existe uma proposta enviada neste pedido.', 'tem_proposta');
  return transacao(async (db) => {
    if (status === 'fechado') await exigirAgendaLivre(db, o);
    await db.query('UPDATE orcamentos SET status = $2, atualizado_em = NOW() WHERE id = $1', [id, status]);
    // Todo negócio fechado vira uma operação persistida (uma por pedido).
    const operacaoId = status === 'fechado' ? await criarOperacao(db, id) : null;
    return { id: Number(id), status, ...(operacaoId ? { operacaoId } : {}) };
  });
}

// ---------------- Avaliações ----------------
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Últimas avaliações com comentário (as de quem a pessoa bloqueou não aparecem). */
export async function comentariosDoFornecedor(fornecedorId, usuarioId, limite = 5) {
  const { rows } = await consulta(
    `SELECT av.nota, av.comentario, av.criado_em, av.contratante_id, u.nome
     FROM avaliacoes av LEFT JOIN usuarios u ON u.id = av.contratante_id
     WHERE av.fornecedor_id = $1 AND av.comentario IS NOT NULL AND av.comentario <> ''
     ORDER BY av.criado_em DESC LIMIT 20`, [fornecedorId]);
  const bloqueados = new Set(await idsBloqueados(usuarioId));
  return rows.filter((r) => !r.contratante_id || !bloqueados.has(String(r.contratante_id))).slice(0, limite).map((r) => {
    const d = new Date(r.criado_em);
    return { nota: r.nota, comentario: r.comentario, nome: r.nome ? primeiroNome(r.nome) : 'Cliente', quando: `${MESES[d.getUTCMonth()]}/${d.getUTCFullYear()}` };
  });
}

/** O contratante avalia o fornecedor depois do negócio fechado (uma vez por pedido). */
export async function avaliar(usuario, orcamentoId, { nota, comentario = '' }) {
  const n = Number(nota);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw new ErroApp(400, 'Escolha de 1 a 5 estrelas.', 'nota');
  const texto = String(comentario ?? '').trim().replace(/\s+/g, ' ');
  if (texto.length > 500) throw new ErroApp(400, 'O comentário pode ter no máximo 500 letras.', 'comentario');
  if (texto && temPalavraProibida(texto)) throw new ErroApp(400, 'O comentário tem palavras que não são permitidas. Revise o texto, por favor.', 'palavra_proibida');
  exigirSemContatoNoTexto(texto);
  const o = (await consulta('SELECT * FROM orcamentos WHERE id = $1', [orcamentoId])).rows[0];
  if (!o || String(o.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Pedido não encontrado.', 'orcamento_inexistente');
  if (o.status !== 'fechado') throw new ErroApp(400, 'Dá para avaliar depois que o negócio for fechado.', 'nao_fechado');
  // Só se avalia um negócio concluído (entrega confirmada): a avaliação mora na operação.
  const op = (await consulta('SELECT id FROM operacoes WHERE orcamento_id = $1', [o.id])).rows[0];
  if (!op) throw new ErroApp(400, 'Dá para avaliar depois que o negócio for concluído e confirmado.', 'nao_concluido');
  return avaliarOperacao(usuario, op.id, { nota: n, comentario: texto });
}

/** Anúncios que a pessoa salvou (só os que continuam no ar e de quem ela não bloqueou). */
export async function listarFavoritos(usuario) {
  const { rows } = await consulta(
    `SELECT a.*, (SELECT arquivo FROM anuncio_fotos f WHERE f.anuncio_id = a.id ORDER BY ordem, id LIMIT 1) AS foto
     FROM favoritos fav JOIN anuncios a ON a.id = fav.anuncio_id JOIN usuarios u ON u.id = a.fornecedor_id
     WHERE fav.usuario_id = $1 AND a.status = 'ativo' AND NOT a.em_analise AND u.suspenso_em IS NULL ORDER BY fav.criado_em DESC LIMIT 200`, [usuario.id]);
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const hoje = agoraLocal(usuario.fuso).data;
  const visiveis = rows.filter((a) => !bloqueados.has(String(a.fornecedor_id)));
  const rep = await reputacao([...new Set(visiveis.map((a) => a.fornecedor_id))]);
  return visiveis.map((a) => ({ ...resumo(a, usuario, hoje, rep), segmento: a.segmento }));
}

/** Anúncios ativos de uma pessoa, para o perfil público. */
export async function anunciosAtivosDe(usuario, fornecedorId) {
  const { rows } = await consulta(
    `SELECT a.*, (SELECT arquivo FROM anuncio_fotos f WHERE f.anuncio_id = a.id ORDER BY ordem, id LIMIT 1) AS foto
     FROM anuncios a WHERE a.fornecedor_id = $1 AND a.status = 'ativo' AND NOT a.em_analise ORDER BY a.criado_em DESC LIMIT 30`, [fornecedorId]);
  const hoje = agoraLocal(usuario.fuso).data;
  const rep = await reputacao([fornecedorId]);
  return rows.map((a) => resumo(a, usuario, hoje, rep));
}
