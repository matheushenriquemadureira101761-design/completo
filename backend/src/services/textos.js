// Textos do app trocados pela equipe no painel (aba "Textos"). Guardado como { "texto original": "texto novo" }.
// O app compara letra por letra com o texto original; por isso a chave é o próprio texto que aparece na tela.
import fs from 'node:fs';
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';

const CHAVE = 'textos';
const MAX_ITENS = 400;
const MAX_TEXTO = 400;
const CATALOGO = JSON.parse(fs.readFileSync(new URL('../conteudo/textos-do-app.json', import.meta.url), 'utf8'));

export async function lerTextos() {
  const { rows } = await consulta('SELECT valor FROM configuracoes WHERE chave = $1', [CHAVE]);
  return rows[0]?.valor ?? {};
}

export async function paraOPainel() {
  return { trocas: await lerTextos(), catalogo: CATALOGO };
}

const semControle = (s) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s);

/** Salva o conjunto inteiro de trocas (o painel manda a lista completa). Troca igual ao original é descartada. */
export async function salvar(corpo = {}) {
  const trocas = corpo.trocas;
  if (!trocas || typeof trocas !== 'object' || Array.isArray(trocas)) throw new ErroApp(400, 'Mande a lista de textos a trocar.', 'textos_invalidos');
  const limpas = {};
  for (const [de, para] of Object.entries(trocas)) {
    if (typeof para !== 'string') throw new ErroApp(400, 'Cada texto novo precisa ser uma frase.', 'textos_invalidos');
    const original = de.trim();
    const novo = para.trim();
    if (!original || original.length > MAX_TEXTO) throw new ErroApp(400, 'Texto original vazio ou muito grande.', 'textos_invalidos');
    if (!novo) continue; // vazio = voltar ao original
    if (novo.length > MAX_TEXTO) throw new ErroApp(400, `O texto novo passa de ${MAX_TEXTO} letras: "${novo.slice(0, 30)}…"`, 'textos_invalidos');
    if (!semControle(original) || !semControle(novo)) throw new ErroApp(400, 'Há caracteres não permitidos no texto.', 'textos_invalidos');
    if (novo !== original) limpas[original] = novo;
  }
  if (Object.keys(limpas).length > MAX_ITENS) throw new ErroApp(400, `Dá para trocar até ${MAX_ITENS} textos.`, 'textos_demais');
  if (Object.keys(limpas).length === 0) await consulta('DELETE FROM configuracoes WHERE chave = $1', [CHAVE]);
  else await consulta(`INSERT INTO configuracoes (chave, valor) VALUES ($1, $2)
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = NOW()`, [CHAVE, JSON.stringify(limpas)]);
  return { trocas: limpas };
}
