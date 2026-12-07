import { readFileSync } from 'node:fs';

// Cada tipo de erro tem um número fixo (ver scripts/numerar-erros.mjs). Quem tem o erro na tela manda o número para a equipe.
// Se aparecer um erro que ainda não foi numerado, ele recebe um número de 5 dígitos (nunca repete os de 4 dígitos).
let NUMEROS = {};
try { NUMEROS = JSON.parse(readFileSync(new URL('../conteudo/codigos-de-erro.json', import.meta.url), 'utf8')); } catch { /* sem arquivo: só os provisórios */ }

export function numeroDoErro(codigo) {
  const c = String(codigo ?? '');
  if (NUMEROS[c]) return NUMEROS[c];
  let h = 7;
  for (const ch of c) h = (h * 31 + ch.charCodeAt(0)) % 80000;
  return 20000 + h;
}
export const codigosNumerados = () => ({ ...NUMEROS });
