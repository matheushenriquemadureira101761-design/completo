// Regras de plano e de entrada que a equipe muda pelo painel (aba "Planos e regras"), sem precisar de versão nova do app.
// Sem nenhuma escolha salva, valem os valores de sempre (PADRAO), que são as decisões do dono.
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';

const CHAVE = 'regras';

export const PADRAO = {
  testeDias: 7,              // dias de teste grátis para quem acabou de se cadastrar (0 = sem teste)
  testeLiberaBasico: true,   // no teste vale o Básico (WhatsApp, GPS, calculadora, sem limite); false = só o Gratuito
  limiteOfertas: 3,          // ofertas ativas do plano Gratuito
  limitePedidos: 3,          // pedidos ativos do plano Gratuito (transporte, cargas abertas e "Preciso de…")
  midiaNoGratuito: true,     // foto e voz no chat do Gratuito
  basicoParaTodosAte: null,  // promoção: todo mundo no Básico até esta data (AAAA-MM-DD)
  cadastroAberto: true,      // false = pausa só os cadastros NOVOS (quem já tem conta continua entrando)
};

const DATA = /^\d{4}-\d{2}-\d{2}$/;

export async function regras() {
  const { rows } = await consulta('SELECT valor FROM configuracoes WHERE chave = $1', [CHAVE]);
  return { ...PADRAO, ...(rows[0]?.valor ?? {}) };
}

export async function paraOPainel() {
  return { atual: await regras(), padrao: PADRAO };
}

function inteiro(v, nome, min, max) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new ErroApp(400, `${nome}: use um número inteiro de ${min} a ${max}.`, 'regra_invalida');
  return n;
}
function sim(v, nome) {
  if (typeof v !== 'boolean') throw new ErroApp(400, `${nome}: escolha sim ou não.`, 'regra_invalida');
  return v;
}

export async function salvar(corpo = {}) {
  const novo = {
    testeDias: inteiro(corpo.testeDias, 'Dias de teste', 0, 60),
    testeLiberaBasico: sim(corpo.testeLiberaBasico, 'Teste libera o Básico'),
    limiteOfertas: inteiro(corpo.limiteOfertas, 'Limite de ofertas do Gratuito', 1, 100),
    limitePedidos: inteiro(corpo.limitePedidos, 'Limite de pedidos do Gratuito', 1, 100),
    midiaNoGratuito: sim(corpo.midiaNoGratuito, 'Foto e voz no Gratuito'),
    cadastroAberto: sim(corpo.cadastroAberto, 'Cadastros abertos'),
    basicoParaTodosAte: null,
  };
  const ate = corpo.basicoParaTodosAte;
  if (ate !== null && ate !== undefined && ate !== '') {
    if (!DATA.test(String(ate)) || Number.isNaN(Date.parse(`${ate}T12:00:00Z`))) throw new ErroApp(400, 'Promoção: informe a data final (AAAA-MM-DD) ou deixe em branco.', 'regra_invalida');
    novo.basicoParaTodosAte = String(ate);
  }
  await consulta(`INSERT INTO configuracoes (chave, valor) VALUES ($1, $2)
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = NOW()`, [CHAVE, JSON.stringify(novo)]);
  return paraOPainel();
}

export async function restaurar() {
  await consulta('DELETE FROM configuracoes WHERE chave = $1', [CHAVE]);
  return paraOPainel();
}

/** Limites do plano Gratuito vindos das regras; Básico e Pró continuam sem limite. */
export function limitesDoPlano(plano, r, PLANOS) {
  if (plano === 'gratuito') return { ofertasAtivas: r.limiteOfertas, pedidosAtivos: r.limitePedidos };
  return PLANOS[plano].limites;
}
