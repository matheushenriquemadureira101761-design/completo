// Na Estrada: o motorista publica rápido a rota e a disponibilidade. Só cidades e data (nada de GPS), e a rota expira sozinha.
// Retorno Inteligente: para uma rota publicada, sugere cargas abertas que combinam. Quem decide é sempre uma pessoa.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { cidadeExiste } from '../lib/validacao.js';
import { agoraLocal, somarDias, diferencaDias } from '../lib/datas.js';
import { distanciaKm, coordenadas } from '../lib/distancia.js';
import { distanciaAoTrecho } from '../lib/geo.js';
import { TIPOS_VEICULO, CARGAS, aceitaCargas, disponivelNaData } from '../lib/veiculos.js';
import { combinaComRota, FOLGA_DIAS } from '../lib/retorno.js';
import { linhaDoPerfil } from '../lib/planos.js';
import { idsBloqueados } from './moderacao.js';
import { primeiroNome } from './assinaturas.js';
import { enviarPush } from './mensagens/push.js';
import { fotosDosVeiculos } from './veiculos.js';
import { exigirPerfil } from '../lib/perfil.js';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
/** Teto técnico contra spam (não é regra de plano): rotas ativas ao mesmo tempo por pessoa. */
const MAX_ROTAS_ATIVAS = 10;
const ANTECEDENCIA_MAX_DIAS = 30;

export const lugar = (cidade, uf, qual) => {
  if (!cidadeExiste(cidade, uf)) throw new ErroApp(400, `Escolha a cidade de ${qual} na lista.`, qual);
  return { cidade, uf };
};

export function veiculoParaCombinar(v) {
  return { status: v.status, cargas: v.cargas, capacidadeKg: v.capacidade_kg, disponivelEm: v.disponivel_em, indisponiveis: v.indisponiveis };
}

/**
 * O que a rota leva, para combinar com as cargas abertas. O veículo é opcional: com veículo, vale o que ele aceita;
 * sem veículo, vale o que a pessoa marcou na rota (cargas gerais, agronegócio ou os dois).
 */
export function veiculoDaRota(r) {
  if (r.veiculo_id != null) return veiculoParaCombinar({ ...r, status: r.v_status }); // com veículo: vale o que ele aceita e a agenda dele
  const seg = r.segmentos ?? 'ambos';
  const cargas = r.cargas ?? Object.keys(CARGAS).filter((c) => seg === 'ambos' || CARGAS[c].segmento === seg);
  return { status: 'ativo', cargas, capacidadeKg: r.capacidade_kg ?? null, disponivelEm: null, indisponiveis: [] };
}
export const SEGMENTOS_ROTA = { cargas_gerais: 'Cargas Gerais', agronegocio: 'Agronegócio', ambos: 'Cargas Gerais e Agronegócio' };

const rotaParaCombinar = (r) => ({ origem: { cidade: r.origem_cidade, uf: r.origem_uf }, destino: { cidade: r.destino_cidade, uf: r.destino_uf }, saida: r.saida, desvioKm: r.desvio_km });

async function notaDe(ids) {
  if (!ids.length) return new Map();
  const r = await consulta(`SELECT fornecedor_id, ROUND(AVG(nota)::numeric, 1) AS media, COUNT(*)::int AS total FROM avaliacoes WHERE fornecedor_id = ANY($1) GROUP BY fornecedor_id`, [ids]);
  return new Map(r.rows.map((x) => [String(x.fornecedor_id), { nota: Number(x.media), avaliacoes: x.total }]));
}

function paraTela(r, hoje) {
  return {
    id: Number(r.id), veiculoId: r.veiculo_id == null ? null : Number(r.veiculo_id), segmentos: r.segmentos ?? 'ambos', segmentosNome: SEGMENTOS_ROTA[r.segmentos ?? 'ambos'], veiculo: r.marca_modelo ? { tipoNome: TIPOS_VEICULO[r.tipo]?.nome ?? r.tipo, marcaModelo: r.marca_modelo, capacidadeKg: r.capacidade_kg } : undefined,
    origem: `${r.origem_cidade} - ${r.origem_uf}`, destino: `${r.destino_cidade} - ${r.destino_uf}`, saida: r.saida, desvioKm: r.desvio_km,
    situacao: r.status === 'cancelada' ? 'cancelada' : r.expira_em < hoje ? 'expirada' : 'ativa',
  };
}

/** Publica uma rota em poucos toques. Expira na data da saída. */
export async function publicarRota(usuario, { veiculoId = null, segmentos = 'ambos', origemCidade, origemUf, destinoCidade, destinoUf, saida, desvioKm = 50 }) {
  exigirPerfil(usuario, 'oferece');
  const origem = lugar(origemCidade, origemUf, 'origem');
  const destino = lugar(destinoCidade, destinoUf, 'destino');
  if (origem.cidade === destino.cidade && origem.uf === destino.uf) throw new ErroApp(400, 'A origem e o destino precisam ser cidades diferentes.', 'destino');
  const hoje = agoraLocal(usuario.fuso).data;
  if (!DATA.test(saida ?? '')) throw new ErroApp(400, 'Escolha a data de saída.', 'saida');
  if (saida < hoje) throw new ErroApp(400, 'Escolha uma data de hoje em diante.', 'saida');
  if (diferencaDias(hoje, saida) > ANTECEDENCIA_MAX_DIAS) throw new ErroApp(400, `A saída pode ser em até ${ANTECEDENCIA_MAX_DIAS} dias.`, 'saida');
  const desvio = Number(desvioKm);
  if (!Number.isInteger(desvio) || desvio < 0 || desvio > 500) throw new ErroApp(400, 'O desvio aceito precisa estar entre 0 e 500 km.', 'desvio');
  if (!SEGMENTOS_ROTA[segmentos]) throw new ErroApp(400, 'Diga se leva cargas gerais, agronegócio ou os dois.', 'segmentos');
  let v = null; // veículo é opcional: se tiver, vai; se não tiver, a rota sai do mesmo jeito
  if (veiculoId != null && veiculoId !== '') {
    v = (await consulta('SELECT * FROM veiculos WHERE id = $1', [veiculoId])).rows[0];
    if (!v || v.status === 'removido') throw new ErroApp(404, 'Veículo não encontrado.', 'veiculo_inexistente');
    if (String(v.dono_id) !== String(usuario.id)) throw new ErroApp(403, 'Esse veículo não é seu.', 'nao_e_dono');
    if (v.status !== 'ativo') throw new ErroApp(400, 'Este veículo está pausado. Reative-o em "Meus veículos" ou publique sem veículo.', 'veiculo_pausado');
    if (!disponivelNaData(veiculoParaCombinar(v), saida)) throw new ErroApp(409, 'Este veículo não está livre nesse dia. Escolha outra data, publique sem veículo ou mude a agenda dele em "Meus veículos".', 'veiculo_ocupado');
  }
  const ativas = (await consulta(`SELECT COUNT(*)::int AS n FROM rotas_estrada WHERE usuario_id = $1 AND status = 'ativa' AND expira_em >= $2`, [usuario.id, hoje])).rows[0].n;
  if (ativas >= MAX_ROTAS_ATIVAS) throw new ErroApp(409, `Você já tem ${MAX_ROTAS_ATIVAS} rotas ativas. Cancele alguma para publicar outra.`, 'muitas_rotas');
  const { rows } = await consulta(
    `INSERT INTO rotas_estrada (usuario_id, veiculo_id, origem_cidade, origem_uf, destino_cidade, destino_uf, saida, expira_em, desvio_km, segmentos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7,$8,$9) RETURNING *`,
    [usuario.id, v?.id ?? null, origem.cidade, origem.uf, destino.cidade, destino.uf, saida, desvio, segmentos]);
  const tela = paraTela({ ...rows[0], tipo: v?.tipo, marca_modelo: v?.marca_modelo, capacidade_kg: v?.capacidade_kg }, hoje);
  // Avisa quem pode precisar dessa rota, mesmo com o app fechado. Se falhar, a rota continua publicada.
  avisarInteressadosNaRota(usuario, rows[0], v).catch((e) => console.warn('[Estrada] aviso da rota falhou:', e.message));
  return tela;
}

const MAX_AVISOS_POR_ROTA = 200;
const RAIO_AUTOMATICO_KM = 80;
const dia = (d) => d.split('-').reverse().slice(0, 2).join('/');

/**
 * Rota nova publicada: push para (1) quem tem carga aberta que combina e (2) quem criou um alerta de cidade por perto.
 * Cada pessoa recebe no máximo um aviso por rota.
 */
export async function avisarInteressadosNaRota(motorista, r, v) {
  const rota = rotaParaCombinar(r);
  const veiculo = v ? veiculoParaCombinar(v) : veiculoDaRota(r);
  const texto = `${primeiroNome(motorista.nome)} vai de ${r.origem_cidade} para ${r.destino_cidade} em ${dia(r.saida)}.`;
  const avisados = new Set([String(motorista.id)]);
  const bloqueados = new Set(await idsBloqueados(motorista.id));
  let total = 0;
  const avisar = async (usuarioId, titulo, corpo, dados) => {
    if (total >= MAX_AVISOS_POR_ROTA || avisados.has(String(usuarioId)) || bloqueados.has(String(usuarioId))) return;
    avisados.add(String(usuarioId)); total++;
    await enviarPush(usuarioId, { titulo, corpo, dados: { tipo: 'rota', rotaId: Number(r.id), ...dados } });
  };

  // 1) Cargas abertas que combinam: a pessoa que precisa de transporte
  const cargas = (await consulta(
    `SELECT p.* FROM pedidos_carga p JOIN usuarios u ON u.id = p.contratante_id
     WHERE p.status = 'aberta' AND p.expira_em >= CURRENT_DATE AND u.suspenso_em IS NULL AND p.contratante_id <> $1 ORDER BY p.criado_em DESC LIMIT 300`, [motorista.id])).rows;
  for (const p of cargas) {
    const m = combinaComRota(rota, { carga: p.carga, pesoKg: p.peso_kg, origem: { cidade: p.origem_cidade, uf: p.origem_uf }, destino: { cidade: p.destino_cidade, uf: p.destino_uf }, dataDesejada: p.data_desejada, dataFim: p.data_fim }, veiculo);
    if (m.ok) await avisar(p.contratante_id, 'Motorista para a sua carga', `${texto} Combina com a sua carga de ${(CARGAS[p.carga]?.nome ?? p.carga).toLowerCase()}.`, { cargaId: Number(p.id) });
  }

  // 2) Alertas de cidade: "avise-me quando passar motorista perto de mim"
  const alertas = (await consulta(`SELECT a.* FROM alertas_estrada a JOIN usuarios u ON u.id = a.usuario_id WHERE u.suspenso_em IS NULL AND a.usuario_id <> $1`, [motorista.id])).rows;
  for (const a of alertas) {
    if (a.carga && !aceitaCargas(veiculo, [a.carga])) continue;
    // "Passa perto": a cidade do alerta fica a menos de `raio` km do TRECHO (não só da saída ou da chegada).
    // Ex.: motorista de Querência para Nova Xavantina passa por Água Boa e avisa quem mora lá.
    const pontoA = coordenadas(a.cidade, a.uf); const ini = coordenadas(r.origem_cidade, r.origem_uf); const fim = coordenadas(r.destino_cidade, r.destino_uf);
    if (!pontoA || !ini || !fim) continue;
    if (distanciaAoTrecho(pontoA, ini, fim) <= a.raio_km) await avisar(a.usuario_id, `Motorista passando perto de ${a.cidade}`, texto, {});
  }

  // 3) Automatico: quem mora perto do trecho recebe sem ter configurado nada (a menos que tenha pedido para parar).
  //    O primeiro aviso explica e pergunta se a pessoa quer continuar. No maximo um aviso automatico por dia por pessoa.
  const ini = coordenadas(r.origem_cidade, r.origem_uf); const fim = coordenadas(r.destino_cidade, r.destino_uf);
  if (ini && fim) {
    const moradores = (await consulta(
      `SELECT id, cidade, uf, aviso_rota FROM usuarios
       WHERE suspenso_em IS NULL AND id <> $1 AND COALESCE(aviso_rota, 'sim') <> 'nao'
         AND (aviso_rota_em IS NULL OR aviso_rota_em < NOW() - INTERVAL '1 day') LIMIT 5000`, [motorista.id])).rows;
    for (const u of moradores) {
      const ponto = coordenadas(u.cidade, u.uf);
      if (!ponto || distanciaAoTrecho(ponto, ini, fim) > RAIO_AUTOMATICO_KM) continue;
      const primeira = u.aviso_rota == null;
      const antes = total;
      await avisar(u.id, `Motorista passando perto de ${u.cidade}`,
        primeira ? `${texto} Se precisar de transporte, você pode pedir um orçamento. Você vai receber avisos assim quando algum motorista passar perto da sua cidade. Quer continuar recebendo?` : texto,
        primeira ? { perguntar: true, motoristaId: Number(motorista.id) } : {});
      if (total > antes) await consulta('UPDATE usuarios SET aviso_rota_em = NOW() WHERE id = $1', [u.id]);
    }
  }
  return { avisados: total };
}

/** Preferencia do aviso automatico: receber (padrao) ou parar. */
export async function avisoAutomatico(usuario) {
  const u = (await consulta('SELECT aviso_rota, cidade, uf FROM usuarios WHERE id = $1', [usuario.id])).rows[0];
  return { receber: u?.aviso_rota !== 'nao', perguntado: u?.aviso_rota != null, cidade: u ? `${u.cidade} - ${u.uf}` : null, raioKm: RAIO_AUTOMATICO_KM };
}
export async function definirAvisoAutomatico(usuario, { receber }) {
  if (typeof receber !== 'boolean') throw new ErroApp(400, 'Diga se quer receber os avisos.', 'receber');
  await consulta(`UPDATE usuarios SET aviso_rota = $2 WHERE id = $1`, [usuario.id, receber ? 'sim' : 'nao']);
  return avisoAutomatico(usuario);
}

/** Alertas de cidade (no máximo 5 por pessoa). */
export async function meusAlertas(usuario) {
  const { rows } = await consulta('SELECT * FROM alertas_estrada WHERE usuario_id = $1 ORDER BY id', [usuario.id]);
  return rows.map((a) => ({ id: Number(a.id), cidade: `${a.cidade} - ${a.uf}`, nome: a.cidade, uf: a.uf, raioKm: a.raio_km, carga: a.carga, cargaNome: a.carga ? CARGAS[a.carga]?.nome ?? a.carga : null }));
}

export async function criarAlerta(usuario, { cidade, uf, raioKm = 80, carga = null }) {
  exigirPerfil(usuario, 'precisa');
  const local = lugar(cidade, uf, 'cidade');
  const raio = Number(raioKm);
  if (!Number.isInteger(raio) || raio < 10 || raio > 300) throw new ErroApp(400, 'O raio precisa estar entre 10 e 300 km.', 'raio');
  if (carga && !CARGAS[carga]) throw new ErroApp(400, 'Escolha o tipo de carga na lista.', 'carga');
  const n = (await consulta('SELECT COUNT(*)::int AS n FROM alertas_estrada WHERE usuario_id = $1', [usuario.id])).rows[0].n;
  if (n >= 5) throw new ErroApp(409, 'Você pode ter até 5 alertas. Apague um para criar outro.', 'muitos_alertas');
  await consulta(
    `INSERT INTO alertas_estrada (usuario_id, cidade, uf, raio_km, carga) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (usuario_id, cidade, uf) DO UPDATE SET raio_km = EXCLUDED.raio_km, carga = EXCLUDED.carga`, [usuario.id, local.cidade, local.uf, raio, carga || null]);
  return { itens: await meusAlertas(usuario) };
}

export async function apagarAlerta(usuario, id) {
  const r = await consulta('DELETE FROM alertas_estrada WHERE id = $1 AND usuario_id = $2', [id, usuario.id]);
  if (!r.rowCount) throw new ErroApp(404, 'Alerta não encontrado.', 'alerta_inexistente');
  return { ok: true };
}

export async function minhasRotas(usuario) {
  const hoje = agoraLocal(usuario.fuso).data;
  const { rows } = await consulta(
    `SELECT r.*, v.tipo, v.marca_modelo, v.capacidade_kg FROM rotas_estrada r LEFT JOIN veiculos v ON v.id = r.veiculo_id
     WHERE r.usuario_id = $1 AND r.criado_em > NOW() - INTERVAL '60 days' ORDER BY r.saida DESC, r.id DESC LIMIT 50`, [usuario.id]);
  return rows.map((r) => paraTela(r, hoje));
}

export async function cancelarRota(usuario, id) {
  const r = await consulta(`UPDATE rotas_estrada SET status = 'cancelada' WHERE id = $1 AND usuario_id = $2 AND status = 'ativa' RETURNING id`, [id, usuario.id]);
  if (!r.rowCount) throw new ErroApp(404, 'Rota não encontrada.', 'rota_inexistente');
  return { id: Number(id), situacao: 'cancelada' };
}

/**
 * Motoristas na estrada para quem precisa de transporte. Filtros opcionais: carga, data e origem/destino.
 * Mostra só cidades e data; nada de posição, telefone ou documento.
 */
export async function listarRotasPublicas(usuario, { carga, data, origemCidade, origemUf, destinoCidade, destinoUf } = {}) {
  const hoje = agoraLocal(usuario.fuso).data;
  const { rows } = await consulta(
    `SELECT r.*, v.tipo, v.marca_modelo, v.capacidade_kg, v.cargas, v.status AS v_status, v.disponivel_em, v.indisponiveis, u.nome, u.profissao
     FROM rotas_estrada r LEFT JOIN veiculos v ON v.id = r.veiculo_id JOIN usuarios u ON u.id = r.usuario_id
     WHERE r.status = 'ativa' AND r.expira_em >= $1 AND (v.id IS NULL OR v.status = 'ativo') AND u.suspenso_em IS NULL AND r.usuario_id <> $2
     ORDER BY r.saida, r.id LIMIT 200`, [hoje, usuario.id]);
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const quer = { origem: origemCidade && cidadeExiste(origemCidade, origemUf) ? { cidade: origemCidade, uf: origemUf } : null, destino: destinoCidade && cidadeExiste(destinoCidade, destinoUf) ? { cidade: destinoCidade, uf: destinoUf } : null };
  const dataOk = DATA.test(data ?? '') ? data : null;
  const notas = await notaDe([...new Set(rows.map((r) => r.usuario_id))]);
  const fotos = await fotosDosVeiculos([...new Set(rows.map((r) => r.veiculo_id).filter((x) => x != null))]);
  const itens = [];
  for (const r of rows) {
    if (bloqueados.has(String(r.usuario_id))) continue;
    const v = veiculoDaRota(r);
    if (carga && CARGAS[carga] && !aceitaCargas(v, [carga])) continue;
    if (dataOk && (Math.abs(diferencaDias(dataOk, r.saida)) > FOLGA_DIAS || !disponivelNaData(v, r.saida))) continue;
    let perto = 0;
    if (quer.origem) { const km = distanciaKm(r.origem_cidade, r.origem_uf, quer.origem.cidade, quer.origem.uf); if (km == null || km > r.desvio_km) continue; perto += km; }
    if (quer.destino) { const km = distanciaKm(r.destino_cidade, r.destino_uf, quer.destino.cidade, quer.destino.uf); if (km == null || km > r.desvio_km) continue; perto += km; }
    const n = notas.get(String(r.usuario_id));
    itens.push({
      ...paraTela(r, hoje), perto, foto: r.veiculo_id == null ? null : fotos.get(String(r.veiculo_id))?.[0]?.url ?? null,
      motorista: { id: Number(r.usuario_id), linha: linhaDoPerfil({ nome: r.nome, profissao: r.profissao, cidade: r.origem_cidade, uf: r.origem_uf }), nota: n?.nota ?? null, avaliacoes: n?.avaliacoes ?? 0 },
    });
  }
  itens.sort((a, b) => a.perto - b.perto || a.saida.localeCompare(b.saida));
  return { itens: itens.slice(0, 50).map(({ perto, ...x }) => x) };
}

/** Retorno Inteligente: cargas abertas que combinam com a minha rota (sugestão; a confirmação é humana). */
export async function retornoDaRota(usuario, rotaId) {
  const hoje = agoraLocal(usuario.fuso).data;
  const r = (await consulta(
    `SELECT r.*, v.status AS v_status, v.cargas, v.capacidade_kg, v.disponivel_em, v.indisponiveis FROM rotas_estrada r LEFT JOIN veiculos v ON v.id = r.veiculo_id
     WHERE r.id = $1 AND r.usuario_id = $2`, [rotaId, usuario.id])).rows[0];
  if (!r) throw new ErroApp(404, 'Rota não encontrada.', 'rota_inexistente');
  if (r.status !== 'ativa' || r.expira_em < hoje) return { rota: { id: Number(r.id), situacao: r.status === 'cancelada' ? 'cancelada' : 'expirada' }, itens: [] };
  const veiculo = veiculoDaRota(r);
  const { rows } = await consulta(
    `SELECT p.*, u.nome, (SELECT status FROM interesses_carga i WHERE i.pedido_carga_id = p.id AND i.transportador_id = $2) AS meu_interesse
     FROM pedidos_carga p JOIN usuarios u ON u.id = p.contratante_id
     WHERE p.status = 'aberta' AND p.expira_em >= $1 AND p.contratante_id <> $2 AND u.suspenso_em IS NULL ORDER BY p.criado_em DESC LIMIT 300`, [hoje, usuario.id]);
  const bloqueados = new Set(await idsBloqueados(usuario.id));
  const itens = [];
  for (const p of rows) {
    if (bloqueados.has(String(p.contratante_id))) continue;
    const c = combinaComRota(rotaParaCombinar(r), {
      carga: p.carga, pesoKg: p.peso_kg, origem: { cidade: p.origem_cidade, uf: p.origem_uf }, destino: { cidade: p.destino_cidade, uf: p.destino_uf }, dataDesejada: p.data_desejada, dataFim: p.data_fim,
    }, veiculo);
    if (!c.ok) continue;
    itens.push({
      id: Number(p.id), carga: p.carga, cargaNome: CARGAS[p.carga]?.nome ?? p.carga, pesoKg: p.peso_kg, origem: `${p.origem_cidade} - ${p.origem_uf}`, destino: `${p.destino_cidade} - ${p.destino_uf}`,
      dataDesejada: p.data_desejada, dataFim: p.data_fim, contratante: primeiroNome(p.nome), pontos: c.pontos, kmOrigem: c.kmOrigem, kmDestino: c.kmDestino, meuInteresse: p.meu_interesse ?? null,
    });
  }
  itens.sort((a, b) => b.pontos - a.pontos);
  return { rota: { id: Number(r.id), situacao: 'ativa', origem: `${r.origem_cidade} - ${r.origem_uf}`, destino: `${r.destino_cidade} - ${r.destino_uf}`, saida: r.saida }, itens: itens.slice(0, 30) };
}

export { somarDias };
