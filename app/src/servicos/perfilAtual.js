// Perfil da conta em uso (oferece / precisa), guardado em memória para a barra de baixo e as telas reagirem na hora quando a pessoa troca.
let atual = null;
const ouvintes = new Set();
export const lerPerfilAtual = () => atual;
export function definirPerfilAtual(p) { atual = p; ouvintes.forEach((f) => f(p)); }
export function ouvirPerfilAtual(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; }
