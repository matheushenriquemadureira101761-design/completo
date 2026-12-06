// Lembra o que a pessoa acabou de procurar ("levar uma geladeira para Nova Xavantina") para já preencher o pedido.
// Só na memória do app; some ao fechar.
let ultima = null;
export const guardarUltimaBusca = (b) => { ultima = b ? { ...b, em: Date.now() } : null; };
/** Só vale por 30 minutos: depois disso não faz sentido preencher sozinho. */
export const lerUltimaBusca = () => (ultima && Date.now() - ultima.em < 30 * 60 * 1000 ? ultima : null);
