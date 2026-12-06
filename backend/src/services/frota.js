// Gestão de frotas (Plano Pró). Opcional e separada de "Meus veículos": o cadastro individual continua igual;
// aqui o dono Pró monta equipe (gestor e motoristas), designa motorista a veículo/operação e acompanha números.
import { consulta, transacao } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { validarCelular, celularE164, formatarCelular } from '../lib/validacao.js';
import { agoraLocal, somarDias } from '../lib/datas.js';
import { TIPOS_VEICULO } from '../lib/veiculos.js';
import { planoDo, primeiroNome } from './assinaturas.js';
import { enviarPush } from './mensagens/push.js';

const PAPEIS = ['gestor', 'motorista'];
/** Teto técnico de pessoas por frota (não é regra de plano: os limites do Pró ainda não foram definidos). */
const MAX_MEMBROS = 50;
const ATIVAS = ['contratado', 'em_andamento', 'aguardando_confirmacao'];

const ehPro = async (usuarioId) => {
  const u = (await consulta('SELECT * FROM usuarios WHERE id = $1', [usuarioId])).rows[0];
  return u ? (await planoDo(u)) === 'pro' : false;
};

/** Papel de alguém na frota de um dono, só se o dono ainda for Pró. Devolve 'gestor', 'motorista' ou null. */
export async function papelNaFrota(donoId, usuarioId) {
  const m = (await consulta(`SELECT papel FROM frota_membros WHERE dono_id = $1 AND usuario_id = $2 AND status = 'ativo'`, [donoId, usuarioId])).rows[0];
  if (!m) return null;
  return (await ehPro(donoId)) ? m.papel : null;
}

/** Donos Pró cujas equipes a pessoa integra (com o papel dela em cada uma). */
export async function frotasDaPessoa(usuarioId) {
  const { rows } = await consulta(`SELECT dono_id, papel FROM frota_membros WHERE usuario_id = $1 AND status = 'ativo'`, [usuarioId]);
  const ok = [];
  for (const r of rows) if (await ehPro(r.dono_id)) ok.push({ donoId: String(r.dono_id), papel: r.papel });
  return ok;
}

/** Em qual frota a pessoa atua: a dela (se for Pró) ou a primeira em que é gestor/motorista. */
export async function empresaDoUsuario(usuario) {
  if ((await planoDo(usuario)) === 'pro') return { donoId: String(usuario.id), papel: 'dono' };
  const f = (await frotasDaPessoa(usuario.id))[0];
  return f ?? null;
}

const soDono = (e) => { if (e?.papel !== 'dono') throw new ErroApp(403, 'Só o dono da frota (Plano Pró) pode fazer isso.', 'so_dono'); };
const soGestao = (e) => { if (!e || e.papel === 'motorista') throw new ErroApp(403, 'Você não tem permissão para isso na frota.', 'sem_permissao'); };

async function membroAtivo(donoId, usuarioId, papel) {
  const m = (await consulta(`SELECT * FROM frota_membros WHERE dono_id = $1 AND usuario_id = $2 AND status = 'ativo' AND papel = $3`, [donoId, usuarioId, papel])).rows[0];
  if (!m) throw new ErroApp(400, 'Escolha um motorista da sua equipe.', 'motorista_invalido');
  return m;
}

// ---------------- Equipe ----------------
export async function convidar(usuario, { whatsapp, papel }) {
  const e = await empresaDoUsuario(usuario);
  soDono(e);
  if (!PAPEIS.includes(papel)) throw new ErroApp(400, 'Escolha se a pessoa é gestor ou motorista.', 'papel');
  const erro = validarCelular(whatsapp);
  if (erro) throw new ErroApp(400, erro, 'celular_invalido');
  const alvo = (await consulta('SELECT * FROM usuarios WHERE whatsapp = $1', [celularE164(whatsapp)])).rows[0];
  if (!alvo || alvo.suspenso_em) throw new ErroApp(404, 'Essa pessoa ainda não tem conta na AGROVINC. Peça para ela se cadastrar e tente de novo.', 'sem_conta');
  if (String(alvo.id) === String(usuario.id)) throw new ErroApp(400, 'Você já é o dono da frota.', 'proprio');
  const total = (await consulta(`SELECT COUNT(*)::int AS n FROM frota_membros WHERE dono_id = $1 AND status IN ('ativo', 'convidado')`, [usuario.id])).rows[0].n;
  const atual = (await consulta('SELECT * FROM frota_membros WHERE dono_id = $1 AND usuario_id = $2', [usuario.id, alvo.id])).rows[0];
  if (atual && ['ativo', 'convidado'].includes(atual.status)) throw new ErroApp(409, 'Essa pessoa já está na sua equipe ou já foi convidada.', 'ja_convidado');
  if (total >= MAX_MEMBROS) throw new ErroApp(409, `A equipe já tem ${MAX_MEMBROS} pessoas.`, 'equipe_cheia');
  const { rows } = await consulta(
    `INSERT INTO frota_membros (dono_id, usuario_id, papel) VALUES ($1, $2, $3)
     ON CONFLICT (dono_id, usuario_id) DO UPDATE SET papel = EXCLUDED.papel, status = 'convidado', criado_em = NOW(), respondido_em = NULL RETURNING id`,
    [usuario.id, alvo.id, papel]);
  await enviarPush(alvo.id, { titulo: 'Convite para uma frota', corpo: `${primeiroNome(usuario.nome)} convidou você como ${papel} na frota. Responda em Gestão de frotas.`, dados: { tipo: 'frota' } });
  return { id: Number(rows[0].id), nome: alvo.nome, papel, status: 'convidado' };
}

export async function convitesRecebidos(usuario) {
  const { rows } = await consulta(
    `SELECT m.id, m.papel, u.nome FROM frota_membros m JOIN usuarios u ON u.id = m.dono_id WHERE m.usuario_id = $1 AND m.status = 'convidado' ORDER BY m.criado_em DESC`, [usuario.id]);
  return rows.map((m) => ({ id: Number(m.id), papel: m.papel, dono: m.nome }));
}

export async function responderConvite(usuario, id, aceitar) {
  const r = await consulta(
    `UPDATE frota_membros SET status = $3, respondido_em = NOW() WHERE id = $1 AND usuario_id = $2 AND status = 'convidado' RETURNING id`, [id, usuario.id, aceitar ? 'ativo' : 'recusado']);
  if (!r.rowCount) throw new ErroApp(404, 'Convite não encontrado.', 'convite_inexistente');
  return { id: Number(id), status: aceitar ? 'ativo' : 'recusado' };
}

/** O dono tira alguém da equipe, ou a própria pessoa sai. O que ela fazia fica sem motorista; o histórico dos negócios não muda. */
export async function removerMembro(usuario, id) {
  const m = (await consulta('SELECT * FROM frota_membros WHERE id = $1', [id])).rows[0];
  if (!m || m.status === 'removido' || (String(m.dono_id) !== String(usuario.id) && String(m.usuario_id) !== String(usuario.id))) throw new ErroApp(404, 'Pessoa não encontrada na equipe.', 'membro_inexistente');
  await transacao(async (db) => {
    await db.query(`UPDATE frota_membros SET status = 'removido', respondido_em = NOW() WHERE id = $1`, [id]);
    await db.query('UPDATE veiculos SET motorista_id = NULL WHERE dono_id = $1 AND motorista_id = $2', [m.dono_id, m.usuario_id]);
    await db.query(`UPDATE operacoes SET motorista_id = NULL WHERE prestador_id = $1 AND motorista_id = $2 AND estado = 'contratado'`, [m.dono_id, m.usuario_id]);
  });
  return { id: Number(id), status: 'removido' };
}

// ---------------- Designação de motorista ----------------
export async function designarMotoristaDoVeiculo(usuario, veiculoId, membroUsuarioId) {
  const e = await empresaDoUsuario(usuario);
  soGestao(e);
  const v = (await consulta('SELECT * FROM veiculos WHERE id = $1', [veiculoId])).rows[0];
  if (!v || v.status === 'removido' || String(v.dono_id) !== e.donoId) throw new ErroApp(404, 'Veículo não encontrado na sua frota.', 'veiculo_inexistente');
  if (membroUsuarioId) await membroAtivo(e.donoId, membroUsuarioId, 'motorista');
  await consulta('UPDATE veiculos SET motorista_id = $2, atualizado_em = NOW() WHERE id = $1', [veiculoId, membroUsuarioId || null]);
  return { id: Number(veiculoId), motoristaId: membroUsuarioId ? Number(membroUsuarioId) : null };
}

export async function designarMotoristaDaOperacao(usuario, operacaoId, membroUsuarioId) {
  const e = await empresaDoUsuario(usuario);
  soGestao(e);
  const op = (await consulta('SELECT * FROM operacoes WHERE id = $1', [operacaoId])).rows[0];
  if (!op || String(op.prestador_id) !== e.donoId) throw new ErroApp(404, 'Negócio não encontrado na sua frota.', 'operacao_inexistente');
  if (!['contratado', 'em_andamento'].includes(op.estado)) throw new ErroApp(409, 'Este negócio já foi encerrado.', 'operacao_encerrada');
  if (membroUsuarioId) await membroAtivo(e.donoId, membroUsuarioId, 'motorista');
  await consulta('UPDATE operacoes SET motorista_id = $2, atualizado_em = NOW() WHERE id = $1', [operacaoId, membroUsuarioId || null]);
  return { id: Number(operacaoId), motoristaId: membroUsuarioId ? Number(membroUsuarioId) : null };
}

// ---------------- Painel da frota ----------------
export async function estadoDaFrota(usuario) {
  const convites = await convitesRecebidos(usuario);
  const e = await empresaDoUsuario(usuario);
  if (!e) return { ativa: false, papel: null, convites };
  const donoNome = (await consulta('SELECT nome FROM usuarios WHERE id = $1', [e.donoId])).rows[0]?.nome;
  // Para quem não é o dono poder sair da equipe pelo app.
  const meuVinculoId = e.papel === 'dono' ? null : Number((await consulta(`SELECT id FROM frota_membros WHERE dono_id = $1 AND usuario_id = $2 AND status = 'ativo'`, [e.donoId, usuario.id])).rows[0]?.id) || null;
  if (e.papel === 'motorista') return { ativa: true, papel: 'motorista', dono: donoNome, meuVinculoId, convites };

  const membros = (await consulta(
    `SELECT m.id, m.usuario_id, m.papel, m.status, u.nome, u.whatsapp FROM frota_membros m JOIN usuarios u ON u.id = m.usuario_id
     WHERE m.dono_id = $1 AND m.status IN ('ativo', 'convidado') ORDER BY m.papel, u.nome`, [e.donoId])).rows;
  const veiculos = (await consulta(
    `SELECT v.id, v.tipo, v.marca_modelo, v.capacidade_kg, v.status, v.motorista_id, um.nome AS motorista,
            (SELECT COUNT(*)::int FROM operacoes op WHERE op.veiculo_id = v.id AND op.estado = ANY($2)) AS em_operacao
     FROM veiculos v LEFT JOIN usuarios um ON um.id = v.motorista_id WHERE v.dono_id = $1 AND v.status <> 'removido' ORDER BY v.marca_modelo`, [e.donoId, ATIVAS])).rows;
  const operacoes = (await consulta(
    `SELECT op.id, op.titulo, op.estado, op.data_servico, op.motorista_id, um.nome AS motorista, v.marca_modelo
     FROM operacoes op LEFT JOIN usuarios um ON um.id = op.motorista_id LEFT JOIN veiculos v ON v.id = op.veiculo_id
     WHERE op.prestador_id = $1 AND op.estado = ANY($2) ORDER BY op.data_servico NULLS LAST, op.id DESC LIMIT 100`, [e.donoId, ATIVAS])).rows;
  return {
    ativa: true, papel: e.papel, dono: donoNome, meuVinculoId, convites,
    membros: membros.map((m) => ({ id: Number(m.id), usuarioId: Number(m.usuario_id), nome: m.nome, whatsapp: e.papel === 'dono' ? formatarCelular(String(m.whatsapp).slice(2)) : undefined, papel: m.papel, status: m.status })),
    veiculos: veiculos.map((v) => ({ id: Number(v.id), tipoNome: TIPOS_VEICULO[v.tipo]?.nome ?? v.tipo, marcaModelo: v.marca_modelo, capacidadeKg: v.capacidade_kg, status: v.status, motoristaId: v.motorista_id ? Number(v.motorista_id) : null, motorista: v.motorista ?? null, emOperacao: v.em_operacao })),
    operacoes: operacoes.map((o) => ({ id: Number(o.id), titulo: o.titulo, estado: o.estado, dataServico: o.data_servico, motoristaId: o.motorista_id ? Number(o.motorista_id) : null, motorista: o.motorista ?? null, veiculo: o.marca_modelo ?? null })),
  };
}

/** Números da frota nos últimos N dias (padrão 30). Só dono e gestor. */
export async function relatorioDaFrota(usuario, { dias = 30 } = {}) {
  const e = await empresaDoUsuario(usuario);
  soGestao(e);
  const n = Math.min(Math.max(Number(dias) || 30, 1), 365);
  const desde = somarDias(agoraLocal(usuario.fuso).data, -n);
  const base = [e.donoId, `${desde}T00:00:00Z`];
  const porEstado = (await consulta(`SELECT estado, COUNT(*)::int AS n FROM operacoes WHERE prestador_id = $1 AND criado_em >= $2 GROUP BY estado`, base)).rows;
  const concluidas = (await consulta(`SELECT COUNT(*)::int AS n, COALESCE(SUM(valor_centavos), 0)::bigint AS valor FROM operacoes WHERE prestador_id = $1 AND estado = 'concluido' AND concluida_em >= $2`, base)).rows[0];
  const porVeiculo = (await consulta(
    `SELECT v.marca_modelo, COUNT(op.id)::int AS n FROM veiculos v LEFT JOIN operacoes op ON op.veiculo_id = v.id AND op.criado_em >= $2 AND op.estado <> 'cancelado'
     WHERE v.dono_id = $1 AND v.status <> 'removido' GROUP BY v.id ORDER BY n DESC, v.marca_modelo`, base)).rows;
  const porMotorista = (await consulta(
    `SELECT u.nome, COUNT(op.id)::int AS n FROM operacoes op JOIN usuarios u ON u.id = op.motorista_id
     WHERE op.prestador_id = $1 AND op.criado_em >= $2 AND op.estado <> 'cancelado' GROUP BY u.id ORDER BY n DESC`, base)).rows;
  return {
    dias: n, desde,
    negocios: Object.fromEntries(porEstado.map((r) => [r.estado, r.n])),
    concluidos: concluidas.n, valorConcluidoCentavos: Number(concluidas.valor),
    porVeiculo: porVeiculo.map((r) => ({ veiculo: r.marca_modelo, negocios: r.n })), porMotorista: porMotorista.map((r) => ({ motorista: r.nome, negocios: r.n })),
  };
}
