// Internet ruim: guarda a última resposta de cada consulta (só leitura) e, se a rede cair, mostra o que já foi visto.
// No navegador o cache sobrevive ao fechar; no celular vale enquanto o app estiver aberto (guardar em disco pede a lib async-storage).
const memoria = new Map();
const ouvintes = new Set();
let semRede = false;
const disco = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } })();
const PREFIXO = 'agrovinc-cache:';

export function guardar(chave, dados) {
  memoria.set(chave, dados);
  try { disco?.setItem(PREFIXO + chave, JSON.stringify(dados).slice(0, 400000)); } catch { /* sem espaço: segue só em memória */ }
  definirSemRede(false);
}
export function lembrar(chave) {
  if (memoria.has(chave)) return memoria.get(chave);
  try { const t = disco?.getItem(PREFIXO + chave); return t ? JSON.parse(t) : undefined; } catch { return undefined; }
}
export const aoSair = new Set(); // outros módulos (ex.: fila de envio) registram aqui o que precisa ser apagado ao sair da conta
export function limparCache() { aoSair.forEach((f) => { try { f(); } catch { /* ignora */ } }); memoria.clear(); try { disco?.removeItem('agrovinc-fila-envio'); } catch { /* ignora */ } try { Object.keys(disco ?? {}).filter((k) => k.startsWith(PREFIXO)).forEach((k) => disco.removeItem(k)); } catch { /* ignora */ } }
export function definirSemRede(v) { if (v !== semRede) { semRede = v; ouvintes.forEach((f) => f(v)); } }
export const estaSemRede = () => semRede;
export function ouvirRede(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
