// Aparência do app (cores, letras e modelo das telas) escolhida pela equipe no painel.
// O app busca em GET /aparencia ao abrir. Se nada foi escolhido, vale a paleta "floresta" (a de sempre).
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { lerTextos } from './textos.js';

const CHAVE = 'aparencia';

// Nomes iguais aos do app (src/tema.js). Cada paleta tem TODAS as cores; a equipe pode trocar uma a uma por cima.
const FLORESTA = {
  fundo: '#F5F3EC', folha: '#FFFFFF', campo: '#FFFFFF', borda: '#E6E2D6', dourado: '#0F3D2E', texto: '#17271F', textoSuave: '#4C5B53',
  textoApagado: '#7B857E', ok: '#1F7A4F', erro: '#B5473C', aviso: '#F3F1E8', desligado: '#DCE3DD', desligadoTexto: '#87938A',
  verdeClaro: '#E4ECE5', verde: '#1B5A44', branco: '#FFFFFF', ouro: '#C9A44C', ouroClaro: '#F4ECD3', ouroEscuro: '#6B5513',
  verdeEscuro: '#0B2E22', verdeMedio: '#1B5A44',
};

export const PALETAS = {
  floresta: { nome: 'Floresta Premium', resumo: 'Verde-floresta e dourado (a de hoje)', cores: FLORESTA },
  terra: {
    nome: 'Terra', resumo: 'Marrom de terra e dourado', cores: {
      ...FLORESTA, fundo: '#F7F2EA', borda: '#E8DFD0', dourado: '#5A3A22', texto: '#2A1D14', textoSuave: '#5C4A3C', textoApagado: '#8A7B6E',
      aviso: '#F5EFE3', desligado: '#E6DDD0', desligadoTexto: '#9A8D80', verdeClaro: '#EFE4D6', verde: '#7A4E2D', ouro: '#D1A038',
      ouroClaro: '#F7EBCB', ouroEscuro: '#6E5212', verdeEscuro: '#3F2616', verdeMedio: '#7A4E2D',
    },
  },
  safra: {
    nome: 'Safra Azul', resumo: 'Azul-petróleo e âmbar', cores: {
      ...FLORESTA, fundo: '#F2F5F7', borda: '#DCE5EA', dourado: '#12394F', texto: '#14222B', textoSuave: '#475A66', textoApagado: '#76858F',
      aviso: '#EEF3F6', desligado: '#DAE3E8', desligadoTexto: '#86949D', verdeClaro: '#E0ECF1', verde: '#1F5C7A', ouro: '#D9A441',
      ouroClaro: '#F8EDD2', ouroEscuro: '#6B4E10', verdeEscuro: '#0B2535', verdeMedio: '#1F5C7A',
    },
  },
  campo: {
    nome: 'Campo Vivo', resumo: 'Verde mais vivo e fundo claro', cores: {
      ...FLORESTA, fundo: '#F7F9F2', borda: '#E2E8D6', dourado: '#2E7D32', texto: '#18291A', textoSuave: '#4A5C4B', textoApagado: '#7A8A7B',
      aviso: '#F1F6E8', desligado: '#DDE6D4', desligadoTexto: '#8A9884', verdeClaro: '#E6F0DC', verde: '#3F8F3F', ouro: '#E0A800',
      ouroClaro: '#FBF0C8', ouroEscuro: '#6B5200', verdeEscuro: '#1B4D1F', verdeMedio: '#3F8F3F',
    },
  },
  grafite: {
    nome: 'Grafite', resumo: 'Cinza escuro e laranja', cores: {
      ...FLORESTA, fundo: '#F4F4F2', borda: '#E0E0DC', dourado: '#2B2F33', texto: '#1C1F22', textoSuave: '#50565B', textoApagado: '#80868B',
      aviso: '#F0F0EC', desligado: '#E0E2E3', desligadoTexto: '#8D9296', verdeClaro: '#E6E8EA', verde: '#3A4046', ouro: '#E07B22',
      ouroClaro: '#FBE9D6', ouroEscuro: '#8A4A0E', verdeEscuro: '#1A1D20', verdeMedio: '#3A4046',
    },
  },
};

// As letras e os modelos de tela precisam estar dentro do app; aqui só os nomes que ele conhece.
export const FONTES = {
  classica: { nome: 'Clássica', resumo: 'Títulos com serifa elegante (Fraunces) e texto Inter' },
  moderna: { nome: 'Moderna', resumo: 'Títulos Archivo e texto Work Sans' },
  limpa: { nome: 'Limpa', resumo: 'Só Inter, em tudo' },
  suave: { nome: 'Suave', resumo: 'Títulos Work Sans e texto Inter' },
};
export const GRADES = {
  cartoes: { nome: 'Cartões', resumo: 'Cada categoria num cartão, com botões Encontrar e Anunciar (o de hoje)' },
  lista: { nome: 'Lista', resumo: 'Linhas simples, uma embaixo da outra' },
  blocos: { nome: 'Blocos', resumo: 'Quadrados grandes lado a lado, com ícone' },
};

const PADRAO = { paleta: 'floresta', fonte: 'classica', grade: 'cartoes', cores: {} };
const HEX = /^#[0-9A-Fa-f]{6}$/;

async function ler() {
  const { rows } = await consulta('SELECT valor, atualizado_em FROM configuracoes WHERE chave = $1', [CHAVE]);
  return rows[0] ? { ...PADRAO, ...rows[0].valor, versao: new Date(rows[0].atualizado_em).getTime() } : { ...PADRAO, versao: 0 };
}

function resolver(c) {
  const base = PALETAS[c.paleta] ?? PALETAS.floresta;
  const cores = { ...base.cores };
  for (const [k, v] of Object.entries(c.cores ?? {})) if (k in FLORESTA && HEX.test(v)) cores[k] = v.toUpperCase();
  return { versao: c.versao, paleta: PALETAS[c.paleta] ? c.paleta : 'floresta', fonte: FONTES[c.fonte] ? c.fonte : 'classica', grade: GRADES[c.grade] ? c.grade : 'cartoes', cores };
}

/** Para o app: tudo já resolvido (cores finais). */
export async function paraOApp() { return { ...resolver(await ler()), textos: await lerTextos() }; }

/** Para o painel: a escolha atual, as cores finais e o catálogo do que existe. */
export async function paraOPainel() {
  const c = await ler();
  return {
    atual: { paleta: c.paleta, fonte: c.fonte, grade: c.grade, cores: c.cores ?? {} },
    resolvida: resolver(c),
    catalogo: {
      paletas: Object.entries(PALETAS).map(([id, p]) => ({ id, nome: p.nome, resumo: p.resumo, cores: p.cores })),
      fontes: Object.entries(FONTES).map(([id, f]) => ({ id, ...f })),
      grades: Object.entries(GRADES).map(([id, g]) => ({ id, ...g })),
      nomesDasCores: Object.keys(FLORESTA),
    },
  };
}

export async function salvar(corpo = {}) {
  const { paleta, fonte, grade, cores = {} } = corpo;
  if (!PALETAS[paleta]) throw new ErroApp(400, 'Escolha uma das paletas da lista.', 'paleta_invalida');
  if (!FONTES[fonte]) throw new ErroApp(400, 'Escolha uma das letras da lista.', 'fonte_invalida');
  if (!GRADES[grade]) throw new ErroApp(400, 'Escolha um dos modelos de tela da lista.', 'grade_invalida');
  const limpas = {};
  for (const [k, v] of Object.entries(cores ?? {})) {
    if (!(k in FLORESTA)) throw new ErroApp(400, `Cor desconhecida: ${String(k).slice(0, 30)}.`, 'cor_invalida');
    if (!HEX.test(String(v))) throw new ErroApp(400, `A cor "${k}" precisa estar no formato #RRGGBB.`, 'cor_invalida');
    // Só guarda o que for diferente da paleta, para trocar de paleta depois não deixar restos.
    if (String(v).toUpperCase() !== PALETAS[paleta].cores[k].toUpperCase()) limpas[k] = String(v).toUpperCase();
  }
  await consulta(`INSERT INTO configuracoes (chave, valor) VALUES ($1, $2)
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = NOW()`, [CHAVE, JSON.stringify({ paleta, fonte, grade, cores: limpas })]);
  return paraOPainel();
}

export async function restaurar() {
  await consulta('DELETE FROM configuracoes WHERE chave = $1', [CHAVE]);
  return paraOPainel();
}
