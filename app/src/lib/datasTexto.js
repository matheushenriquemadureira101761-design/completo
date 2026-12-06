// Datas como texto 'AAAA-MM-DD' (sem fuso), igual ao servidor. Funções puras, testadas em test/logica.test.mjs.
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const pad = (n) => String(n).padStart(2, '0');

export const chaveData = (ano, mes0, dia) => `${ano}-${pad(mes0 + 1)}-${pad(dia)}`; // mes0: 0 a 11
export const hojeLocal = (agora = new Date()) => chaveData(agora.getFullYear(), agora.getMonth(), agora.getDate());
export const partesData = (data) => { const [a, m, d] = data.split('-').map(Number); return { a, m: m - 1, d }; };
export const nomeDoDia = (data) => { const { a, m, d } = partesData(data); return DIAS[new Date(a, m, d).getDay()]; };

export function somarDiasTexto(data, n) {
  const { a, m, d } = partesData(data);
  const t = new Date(a, m, d + n);
  return chaveData(t.getFullYear(), t.getMonth(), t.getDate());
}

/** Quantos dias de `a` até `b` (b - a), sem erro na virada do horário de verão. */
export function diasEntre(a, b) {
  const x = partesData(a); const y = partesData(b);
  return Math.round((Date.UTC(y.a, y.m, y.d) - Date.UTC(x.a, x.m, x.d)) / 86400000);
}

/** "sex, 11/12/2026" */
export function dataLonga(data) {
  if (!data) return '';
  const { a, m, d } = partesData(data);
  return `${nomeDoDia(data).slice(0, 3)}, ${pad(d)}/${pad(m + 1)}/${a}`;
}
