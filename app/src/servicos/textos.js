// Textos que a equipe trocou pelo painel (aba "Textos"). Chave = texto original do app, valor = texto novo.
// O Text e o TextInput do app (src/shim/react-native.js) consultam aqui na hora de mostrar. Só vale para texto igual ao original,
// letra por letra; frases que levam nome, número ou data no meio (ex.: "Olá, João") não são trocadas.
const mapa = Object.create(null);

export function aplicarTextos(novo) {
  for (const k of Object.keys(mapa)) delete mapa[k];
  if (!novo || typeof novo !== 'object') return;
  for (const [de, para] of Object.entries(novo)) if (typeof para === 'string' && para.length) mapa[de] = para;
}

export const trocar = (s) => (typeof s === 'string' && s in mapa ? mapa[s] : s);
export const trocarFilhos = (f) => (typeof f === 'string' ? trocar(f) : Array.isArray(f) ? f.map(trocar) : f);
