// Cargas abertas (demanda de transporte) e o interesse dos motoristas. Aceitar o interesse cria a operação.
import { exigirPerfil } from '../lib/perfil.js';
import { consulta, transacao } from '../db.js';
import { ErroApp, conferirValorVisto } from '../lib/erros.js';
import { agoraLocal, somarDias, diferencaDias, formatarDataBR } from '../lib/datas.js';
import { CARGAS, TIPOS_VEICULO, aceitaCargas, disponivelNaData } from '../lib/veiculos.js';
import { combinaComRota } from '../lib/retorno.js';
import { linhaDoPerfil } from '../lib/planos.js';
import { exigirVaga } from './limites.js';
import { haBloqueio } from './moderacao.js';
import { primeiroNome } from './assinaturas.js';
import { garantirConversaDaCarga, avisoDoSistema } from './chat.js';
import { criarOperacaoDeCarga } from './operacoes.js';
import { lugar, veiculoParaCombinar, veiculoDaRota } from './estrada.js';
import { enviarPush } from './mensagens/push.js';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const situacaoDe = (c, hoje) => (c.status !== 'aberta' ? c.status : c.expira_em < hoje ? 'expirada' : 'aberta');

function paraTela(c, hoje, extra = {}) {
  return {
    id: Number(c.id), carga: c.carga, cargaNome: CARGAS[c.carga]?.nome ?? c.carga, pesoKg: c.peso_kg,
    origem: `${c.origem_cidade} - ${c.origem_uf}`, destino: `${c.destino_cidade} - ${c.destino_uf}`, dataDesejada: c.data_desejada, dataFim: c.data_fim,
    situacao: situacaoDe(c, hoje), ...extra,
  };
}

/** Publica uma carga aberta. Conta como "pedido de transporte ativo" no limite do plano Gratuito. */
export async function publicarCarga(usuario, { carga, pesoKg = null, origemCidade, origemUf, destinoCidade, destinoUf, dataDesejada, dataFim = null }) {
  exigirPerfil(usuario, 'precisa');
  if (!CARGAS[carga]) throw new ErroApp(400, 'Escolha o tipo de carga na lista.', 'carga');
  const origem = lugar(origemCidade, origemUf, 'origem');
  const destino = lugar(destinoCidade, destinoUf, 'destino');
  if (origem.cidade === destino.cidade && origem.uf === destino.uf) throw new ErroApp(400, 'A origem e o destino precisam ser cidades diferentes.', 'destino');
  const hoje = agoraLocal(usuario.fuso).data;
  if (!DATA.test(dataDesejada ?? '')) throw new ErroApp(400, 'Escolha a data.', 'data');
  if (dataDesejada < hoje) throw new ErroApp(400, 'Escolha uma data de hoje em diante.', 'data');
  if (dataFim && (!DATA.test(dataFim) || dataFim < dataDesejada)) throw new ErroApp(400, 'A data final precisa ser depois da data inicial.', 'data_fim');
  if (dataFim && diferencaDias(dataDesejada, dataFim) > 59) throw new ErroApp(400, 'O período pode ter no máximo 60 dias.', 'data_fim');
  let peso = null;
  if (pesoKg !== null && pesoKg !== '' && pesoKg !== undefined) {
    peso = Number(pesoKg);
    if (!Number.isInteger(peso) || peso <= 0 || peso > 100000) throw new ErroApp(400, 'Confira o peso da carga, em quilos.', 'peso');
  }
  return transacao(async (db) => {
    await exigirVaga(usuario, 'pedidosAtivos', db);
    const { rows } = await db.query(
      `INSERT INTO pedidos_carga (contratante_id, carga, peso_kg, origem_cidade, origem_uf, destino_cidade, destino_uf, data_desejada, data_fim, expira_em)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [usuario.id, carga, peso, origem.cidade, origem.uf, destino.cidade, destino.uf, dataDesejada, dataFim || null, dataFim || dataDesejada]);
    return { rota: rows[0] };
  }).then(async ({ rota: c }) => {
    avisarMotoristasDaCarga(usuario, c).catch((e) => console.warn('[Cargas] aviso da carga falhou:', e.message));
    return paraTela(c, hoje);
  });
}

/** Carga nova: push para os motoristas que têm rota ativa compatível (veículo aceita, cabe, data e trecho). */
export async function avisarMotoristasDaCarga(dono, c) {
  const { rows } = await consulta(
    `SELECT r.*, v.status AS v_status, v.cargas, v.capacidade_kg, v.disponivel_em, v.indisponiveis
     FROM rotas_estrada r LEFT JOIN veiculos v ON v.id = r.veiculo_id JOIN usuarios u ON u.id = r.usuario_id
     WHERE r.status = 'ativa' AND r.expira_em >= CURRENT_DATE AND (v.id IS NULL OR v.status = 'ativo') AND u.suspenso_em IS NULL AND r.usuario_id <> $1 LIMIT 300`, [dono.id]);
  const avisados = new Set();
  for (const r of rows) {
    if (avisados.has(String(r.usuario_id)) || avisados.size >= 200 || await haBloqueio(dono.id, r.usuario_id)) continue;
    const m = combinaComRota(
      { origem: { cidade: r.origem_cidade, uf: r.origem_uf }, destino: { cidade: r.destino_cidade, uf: r.destino_uf }, saida: r.saida, desvioKm: r.desvio_km },
      { carga: c.carga, pesoKg: c.peso_kg, origem: { cidade: c.origem_cidade, uf: c.origem_uf }, destino: { cidade: c.destino_cidade, uf: c.destino_uf }, dataDesejada: c.data_desejada, dataFim: c.data_fim },
      veiculoDaRota(r));
    if (!m.ok) continue;
    avisados.add(String(r.usuario_id));
    await enviarPush(r.usuario_id, {
      titulo: 'Carga para a sua rota',
      corpo: `${CARGAS[c.carga]?.nome ?? c.carga} de ${c.origem_cidade} para ${c.destino_cidade}, ${formatarDataBR(c.data_desejada, false)}. Toque para ver.`,
      dados: { tipo: 'carga', cargaId: Number(c.id), rotaId: Number(r.id) },
    });
  }
  return { avisados: avisados.size };
}

export async function minhasCargas(usuario) {
  const hoje = agoraLocal(usuario.fuso).data;
  const { rows } = await consulta(
    `SELECT p.*, (SELECT COUNT(*)::int FROM interesses_carga i WHERE i.pedido_carga_id = p.id AND i.status = 'enviada') AS interesses
     FROM pedidos_carga p WHERE p.contratante_id = $1 AND p.criado_em > NOW() - INTERVAL '90 days' ORDER BY p.criado_em DESC LIMIT 50`, [usuario.id]);
  return rows.map((c) => paraTela(c, hoje, { interesses: c.interesses }));
}

async function daPessoa(usuario, id, db = { query: consulta }) {
  const c = (await db.query('SELECT * FROM pedidos_carga WHERE id = $1', [id])).rows[0];
  if (!c || String(c.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Carga não encontrada.', 'carga_inexistente');
  return c;
}

export async function cancelarCarga(usuario, id) {
  const c = await daPessoa(usuario, id);
  if (c.status !== 'aberta') throw new ErroApp(409, 'Esta carga já foi encerrada.', 'carga_encerrada');
  await transacao(async (db) => {
    await db.query(`UPDATE pedidos_carga SET status = 'cancelada' WHERE id = $1`, [id]);
    await db.query(`UPDATE interesses_carga SET status = 'recusada' WHERE pedido_carga_id = $1 AND status = 'enviada'`, [id]);
  });
  return { id: Number(id), situacao: 'cancelada' };
}

/** Motoristas na estrada que combinam com a minha carga. */
export async function rotasParaCarga(usuario, cargaId) {
  const c = await daPessoa(usuario, cargaId);
  const hoje = agoraLocal(usuario.fuso).data;
  if (situacaoDe(c, hoje) !== 'aberta') return { itens: [] };
  const { rows } = await consulta(
    `SELECT r.*, v.status AS v_status, v.cargas, v.capacidade_kg, v.disponivel_em, v.indisponiveis, v.tipo, v.marca_modelo, u.nome, u.profissao
     FROM rotas_estrada r LEFT JOIN veiculos v ON v.id = r.veiculo_id JOIN usuarios u ON u.id = r.usuario_id
     WHERE r.status = 'ativa' AND r.expira_em >= $1 AND (v.id IS NULL OR v.status = 'ativo') AND u.suspenso_em IS NULL AND r.usuario_id <> $2 ORDER BY r.saida LIMIT 300`, [hoje, usuario.id]);
  const itens = [];
  for (const r of rows) {
    if (await haBloqueio(usuario.id, r.usuario_id)) continue;
    const m = combinaComRota(
      { origem: { cidade: r.origem_cidade, uf: r.origem_uf }, destino: { cidade: r.destino_cidade, uf: r.destino_uf }, saida: r.saida, desvioKm: r.desvio_km },
      { carga: c.carga, pesoKg: c.peso_kg, origem: { cidade: c.origem_cidade, uf: c.origem_uf }, destino: { cidade: c.destino_cidade, uf: c.destino_uf }, dataDesejada: c.data_desejada, dataFim: c.data_fim },
      veiculoDaRota(r));
    if (!m.ok) continue;
    itens.push({
      rotaId: Number(r.id), motorista: linhaDoPerfil({ nome: r.nome, profissao: r.profissao, cidade: r.origem_cidade, uf: r.origem_uf }),
      veiculo: r.marca_modelo ? `${TIPOS_VEICULO[r.tipo]?.nome ?? r.tipo} · ${r.marca_modelo}` : null, origem: `${r.origem_cidade} - ${r.origem_uf}`, destino: `${r.destino_cidade} - ${r.destino_uf}`, saida: r.saida, pontos: m.pontos,
    });
  }
  itens.sort((a, b) => b.pontos - a.pontos);
  return { itens: itens.slice(0, 30) };
}

/** Quem publicou a carga chama um motorista que está na estrada: abre a conversa (ele decide se tem interesse). */
export async function convidarMotorista(usuario, cargaId, { rotaId }) {
  const c = await daPessoa(usuario, cargaId);
  if (situacaoDe(c, agoraLocal(usuario.fuso).data) !== 'aberta') throw new ErroApp(409, 'Esta carga já foi encerrada.', 'carga_encerrada');
  const r = (await consulta(`SELECT * FROM rotas_estrada WHERE id = $1 AND status = 'ativa'`, [rotaId])).rows[0];
  if (!r || String(r.usuario_id) === String(usuario.id)) throw new ErroApp(404, 'Rota não encontrada.', 'rota_inexistente');
  if (await haBloqueio(usuario.id, r.usuario_id)) throw new ErroApp(403, 'Não é possível chamar esta pessoa.', 'bloqueado');
  const conversa = await garantirConversaDaCarga({ cargaId: c.id, titulo: `Carga: ${c.origem_cidade} para ${c.destino_cidade}`, contratanteId: usuario.id, transportadorId: r.usuario_id });
  const corpo = `${primeiroNome(usuario.nome)} chamou você para levar ${(CARGAS[c.carga]?.nome ?? c.carga).toLowerCase()} de ${c.origem_cidade} para ${c.destino_cidade}, em ${formatarDataBR(c.data_desejada, false)}.`;
  await avisoDoSistema({ conversaId: conversa.id, corpo, notificar: { usuarioId: r.usuario_id, titulo: 'Carga para a sua rota', corpo } });
  return { conversaId: Number(conversa.id) };
}

/** O motorista diz "levo essa carga" por um valor. É uma oferta: quem publicou a carga aceita ou recusa. */
export async function registrarInteresse(usuario, cargaId, { veiculoId, rotaId = null, valorCentavos }) {
  exigirPerfil(usuario, 'oferece');
  const valor = Number(valorCentavos);
  if (!Number.isInteger(valor) || valor <= 0 || valor > 100000000) throw new ErroApp(400, 'Confira o valor.', 'valor');
  const hoje = agoraLocal(usuario.fuso).data;
  const c = (await consulta('SELECT * FROM pedidos_carga WHERE id = $1', [cargaId])).rows[0];
  if (!c || situacaoDe(c, hoje) !== 'aberta') throw new ErroApp(404, 'Esta carga não está mais disponível.', 'carga_inexistente');
  if (String(c.contratante_id) === String(usuario.id)) throw new ErroApp(400, 'Esta carga é sua.', 'propria_carga');
  if (await haBloqueio(usuario.id, c.contratante_id)) throw new ErroApp(403, 'Não é possível se oferecer para esta carga.', 'bloqueado');
  const v = (await consulta('SELECT * FROM veiculos WHERE id = $1', [veiculoId])).rows[0];
  if (!v || v.status === 'removido') throw new ErroApp(404, 'Veículo não encontrado.', 'veiculo_inexistente');
  if (String(v.dono_id) !== String(usuario.id)) throw new ErroApp(403, 'Esse veículo não é seu.', 'nao_e_dono');

  // O veículo precisa aceitar a carga, caber e estar livre nas datas. Com uma rota publicada, a região também precisa combinar.
  const veiculo = veiculoParaCombinar(v);
  if (veiculo.status !== 'ativo') throw new ErroApp(409, 'Este veículo está pausado.', 'veiculo_indisponivel');
  if (!aceitaCargas(veiculo, [c.carga])) throw new ErroApp(409, `Este veículo não transporta ${(CARGAS[c.carga]?.nome ?? c.carga).toLowerCase()}.`, 'carga_incompativel');
  if (c.peso_kg && veiculo.capacidadeKg && veiculo.capacidadeKg < c.peso_kg) throw new ErroApp(409, 'A carga é mais pesada do que o veículo aguenta.', 'capacidade');
  for (let d = c.data_desejada; d <= (c.data_fim || c.data_desejada); d = somarDias(d, 1)) {
    if (!disponivelNaData(veiculo, d)) throw new ErroApp(409, `Este veículo não está livre em ${formatarDataBR(d, false)}.`, 'veiculo_ocupado');
  }
  if (rotaId) {
    const r = (await consulta(`SELECT * FROM rotas_estrada WHERE id = $1 AND usuario_id = $2`, [rotaId, usuario.id])).rows[0];
    if (!r) throw new ErroApp(404, 'Rota não encontrada.', 'rota_inexistente');
  }

  const ja = (await consulta('SELECT * FROM interesses_carga WHERE pedido_carga_id = $1 AND transportador_id = $2', [cargaId, usuario.id])).rows[0];
  if (ja && ja.status !== 'enviada') throw new ErroApp(409, 'Você já se ofereceu para esta carga e a resposta foi dada.', 'interesse_encerrado');
  const { rows } = await consulta(
    `INSERT INTO interesses_carga (pedido_carga_id, transportador_id, veiculo_id, rota_id, valor_centavos) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (pedido_carga_id, transportador_id) DO UPDATE SET veiculo_id = EXCLUDED.veiculo_id, rota_id = EXCLUDED.rota_id, valor_centavos = EXCLUDED.valor_centavos RETURNING id`,
    [cargaId, usuario.id, v.id, rotaId || null, valor]);
  const conversa = await garantirConversaDaCarga({ cargaId: c.id, titulo: `Carga: ${c.origem_cidade} para ${c.destino_cidade}`, contratanteId: c.contratante_id, transportadorId: usuario.id });
  const corpo = `${primeiroNome(usuario.nome)} se ofereceu para levar a carga por ${reais(valor)}.`;
  await avisoDoSistema({ conversaId: conversa.id, corpo, notificar: { usuarioId: c.contratante_id, titulo: 'Um motorista quer levar sua carga', corpo } });
  return { id: Number(rows[0].id), conversaId: Number(conversa.id), atualizado: Boolean(ja) };
}

export async function interessesDaCarga(usuario, cargaId) {
  await daPessoa(usuario, cargaId);
  const { rows } = await consulta(
    `SELECT i.*, u.nome, u.profissao, v.marca_modelo, v.tipo, v.capacidade_kg,
            (SELECT ROUND(AVG(nota)::numeric, 1) FROM avaliacoes a WHERE a.fornecedor_id = i.transportador_id) AS nota,
            (SELECT COUNT(*)::int FROM avaliacoes a WHERE a.fornecedor_id = i.transportador_id) AS avaliacoes
     FROM interesses_carga i JOIN usuarios u ON u.id = i.transportador_id LEFT JOIN veiculos v ON v.id = i.veiculo_id
     WHERE i.pedido_carga_id = $1 ORDER BY i.criado_em DESC`, [cargaId]);
  return rows.map((i) => ({
    id: Number(i.id), status: i.status, valorCentavos: i.valor_centavos, valor: reais(i.valor_centavos),
    motorista: { id: Number(i.transportador_id), linha: linhaDoPerfil({ nome: i.nome, profissao: i.profissao }), nota: i.nota == null ? null : Number(i.nota), avaliacoes: i.avaliacoes },
    veiculo: i.marca_modelo ? `${TIPOS_VEICULO[i.tipo]?.nome ?? i.tipo} · ${i.marca_modelo}${i.capacidade_kg ? ` · ${i.capacidade_kg.toLocaleString('pt-BR')} kg` : ''}` : null,
  }));
}

/** Aceitar é a confirmação de quem publicou a carga: fecha a carga, recusa os outros e cria a operação (tudo ou nada). */
export async function aceitarInteresse(usuario, interesseId, valorVisto) {
  const r = await transacao(async (db) => {
    const i0 = (await db.query('SELECT pedido_carga_id FROM interesses_carga WHERE id = $1', [interesseId])).rows[0];
    if (!i0) throw new ErroApp(404, 'Oferta não encontrada.', 'interesse_inexistente');
    const c = (await db.query('SELECT * FROM pedidos_carga WHERE id = $1 FOR UPDATE', [i0.pedido_carga_id])).rows[0];
    if (!c || String(c.contratante_id) !== String(usuario.id)) throw new ErroApp(404, 'Oferta não encontrada.', 'interesse_inexistente');
    if (c.status !== 'aberta') throw new ErroApp(409, 'Esta carga já foi encerrada.', 'carga_encerrada');
    if (c.expira_em < agoraLocal(usuario.fuso).data) throw new ErroApp(409, 'A data desta carga já passou. Publique uma nova.', 'carga_expirada');
    // Lê a oferta já trancada: o valor usado daqui para frente é o atual, não o de antes de trancar.
    const i = (await db.query('SELECT * FROM interesses_carga WHERE id = $1 FOR UPDATE', [interesseId])).rows[0];
    if (i.status !== 'enviada') throw new ErroApp(409, 'Esta oferta já foi respondida.', 'interesse_encerrado');
    conferirValorVisto(valorVisto, i.valor_centavos);
    // Reconfere a agenda: o veículo pode ter fechado outro negócio nesse meio tempo.
    if (i.veiculo_id) {
      const v = (await db.query('SELECT * FROM veiculos WHERE id = $1 FOR UPDATE', [i.veiculo_id])).rows[0];
      for (let d = c.data_desejada; d <= (c.data_fim || c.data_desejada); d = somarDias(d, 1)) {
        if (!v || !disponivelNaData(veiculoParaCombinar(v), d)) throw new ErroApp(409, 'O veículo deste motorista não está mais livre nessas datas.', 'veiculo_ocupado');
      }
    }
    await db.query(`UPDATE interesses_carga SET status = 'aceita' WHERE id = $1`, [interesseId]);
    await db.query(`UPDATE interesses_carga SET status = 'recusada' WHERE pedido_carga_id = $1 AND id <> $2 AND status = 'enviada'`, [c.id, interesseId]);
    await db.query(`UPDATE pedidos_carga SET status = 'atendida' WHERE id = $1`, [c.id]);
    const conversa = await garantirConversaDaCarga({ cargaId: c.id, titulo: `Carga: ${c.origem_cidade} para ${c.destino_cidade}`, contratanteId: c.contratante_id, transportadorId: i.transportador_id }, db);
    const operacaoId = await criarOperacaoDeCarga(db, { carga: c, interesse: i, conversaId: conversa.id });
    return { operacaoId, conversaId: Number(conversa.id), transportadorId: i.transportador_id };
  });
  await avisoDoSistema({
    conversaId: r.conversaId, corpo: `${primeiroNome(usuario.nome)} aceitou a oferta. Negócio fechado!`,
    notificar: { usuarioId: r.transportadorId, titulo: 'Oferta aceita', corpo: `${primeiroNome(usuario.nome)} aceitou levar com você. Veja em Meus negócios.` },
  }).catch(() => {});
  return { operacaoId: r.operacaoId, conversaId: r.conversaId };
}

export async function recusarInteresse(usuario, interesseId) {
  const i = (await consulta(
    `SELECT i.* FROM interesses_carga i JOIN pedidos_carga c ON c.id = i.pedido_carga_id WHERE i.id = $1 AND c.contratante_id = $2`, [interesseId, usuario.id])).rows[0];
  if (!i) throw new ErroApp(404, 'Oferta não encontrada.', 'interesse_inexistente');
  if (i.status !== 'enviada') throw new ErroApp(409, 'Esta oferta já foi respondida.', 'interesse_encerrado');
  await consulta(`UPDATE interesses_carga SET status = 'recusada' WHERE id = $1`, [interesseId]);
  return { id: Number(interesseId), status: 'recusada' };
}

/** Ofertas que eu mandei como motorista. */
export async function meusInteresses(usuario) {
  const { rows } = await consulta(
    `SELECT i.*, c.carga, c.origem_cidade, c.origem_uf, c.destino_cidade, c.destino_uf, c.data_desejada, c.status AS carga_status
     FROM interesses_carga i JOIN pedidos_carga c ON c.id = i.pedido_carga_id WHERE i.transportador_id = $1 ORDER BY i.criado_em DESC LIMIT 50`, [usuario.id]);
  return rows.map((i) => ({
    id: Number(i.id), cargaId: Number(i.pedido_carga_id), status: i.status, valor: reais(i.valor_centavos), cargaNome: CARGAS[i.carga]?.nome ?? i.carga,
    origem: `${i.origem_cidade} - ${i.origem_uf}`, destino: `${i.destino_cidade} - ${i.destino_uf}`, dataDesejada: i.data_desejada,
  }));
}
