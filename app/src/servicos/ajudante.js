// Ajudante: balão que acompanha a pessoa pelas telas do app, passo a passo, e só avança quando ela quiser.
// Os passos mudam conforme o perfil (quem oferece, quem precisa, os dois) e a idade (60 anos ou mais: com abertura e mais calma).
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const CHAVE = 'agrovinc_ajudante';
const web = Platform.OS === 'web';
// estado: 'parado' (nunca começou) | 'andando' | 'fechado' (a pessoa fechou) | 'fim' (terminou)
let guardado = { estado: 'parado', passo: 0 };
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f());

function salvar() {
  const texto = JSON.stringify(guardado);
  try { if (web) globalThis.localStorage?.setItem(CHAVE, texto); else SecureStore.setItemAsync(CHAVE, texto); } catch { /* ignora */ }
}

(async () => {
  try {
    const bruto = web ? globalThis.localStorage?.getItem(CHAVE) : await SecureStore.getItemAsync(CHAVE);
    const v = bruto ? JSON.parse(bruto) : null;
    if (v && typeof v.passo === 'number' && ['parado', 'andando', 'fechado', 'fim'].includes(v.estado)) { guardado = v; avisar(); }
  } catch { /* começa do zero */ }
})();

export const useAjudante = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => guardado);

function mudar(novo) { guardado = { ...guardado, ...novo }; salvar(); avisar(); }
export const iniciarAjudante = () => mudar({ estado: 'andando', passo: 0 });
export const irParaPasso = (n) => mudar({ estado: 'andando', passo: n });
export const fecharAjudante = () => mudar({ estado: 'fechado' });
export const terminarAjudante = () => mudar({ estado: 'fim', passo: 0 });

/** Telas onde o balão e o botão "?" podem aparecer (as telas de entrada e cadastro ficam de fora). */
export const TELAS_DO_AJUDANTE = ['/inicio', '/buscar', '/anunciar', '/pedidos', '/conta', '/estrada', '/preciso', '/guia', '/oportunidades', '/cargas', '/conversas', '/meus-negocios', '/meus-veiculos', '/primeiros-passos'];

const DO_OFERECE = [
  { onde: '/inicio', texto: 'Aqui é a tela inicial. Para mostrar por onde você vai passar, abra "Na Estrada".', botao: 'Me leve até lá' },
  { onde: '/estrada', texto: 'Primeiro cadastre o seu veículo. Depois escolha de onde sai, para onde vai e o dia, e toque em "Publicar rota".', botao: 'Próximo' },
  { onde: '/anunciar', texto: 'Aqui você faz um anúncio do que oferece, com fotos e preço. Quem procura na sua região vai ver.', botao: 'Próximo' },
  { onde: '/oportunidades', texto: 'Aqui aparecem os pedidos de clientes perto de você. Toque em um para responder com um valor.', botao: 'Próximo' },
];
const DO_PRECISA = [
  { onde: '/inicio', texto: 'Para pedir o que você precisa, toque em "Preciso de uma máquina ou serviço".', botao: 'Me leve até lá', ir: '/preciso' },
  { onde: '/preciso', texto: 'Escreva o que você precisa e publique. Quem tem vai responder com um valor.', botao: 'Próximo' },
  { onde: '/guia', texto: 'No Guia da região você acha oficinas, drones, guincho e outras empresas perto de você, com telefone.', botao: 'Próximo' },
  { onde: '/estrada', texto: 'Aqui você cria um aviso: quando um motorista publicar uma rota perto de você, o app te avisa.', botao: 'Próximo' },
];

/** Monta os passos para esta pessoa. O destino de cada passo é a tela do passo seguinte. */
export function montarPassos({ oferece, precisa, idade }) {
  const idoso = Number(idade) >= 60;
  const lista = [];
  if (idoso) lista.push({ onde: '/inicio', texto: 'Oi! Eu sou o ajudante do AGROVINC. Vou te mostrar, passo a passo, como usar o app. Você pode me fechar quando quiser.', botao: 'Vamos começar' });
  if (oferece) lista.push(...DO_OFERECE);
  if (precisa) lista.push(...DO_PRECISA);
  if (idoso) lista.push({ onde: '/conversas', texto: 'Toda conversa com clientes ou motoristas fica aqui. É aqui que vocês combinam o valor e a data.', botao: 'Próximo' });
  lista.push({ onde: '/inicio', texto: 'Pronto! Você já conhece o essencial. Para me chamar de novo, toque no "?" no canto da tela.', botao: 'Terminar', fim: true });
  // Cada passo leva para a tela do seguinte (o primeiro passo do "precisa" já tem destino próprio).
  return lista.map((p, i) => ({ ...p, ir: p.fim ? null : (lista[i + 1]?.onde ?? '/inicio') }));
}
