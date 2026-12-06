// Tamanho das letras escolhido pela pessoa (dentro do app, além do tamanho do sistema do celular).
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// O padrão já é "Grande": muita gente do campo tem mais idade e as letras pequenas cansam. Quem quiser, volta ao Normal em Minha conta.
export const OPCOES = [{ valor: 1, nome: 'Normal' }, { valor: 1.25, nome: 'Grande' }, { valor: 1.5, nome: 'Bem grande' }];
const PADRAO = 1.25;
const CHAVE = 'agrovinc_letras';
const web = Platform.OS === 'web';
let escala = PADRAO;
const ouvintes = new Set();
// No navegador as letras são fixas em pixels; o zoom da página faz o mesmo papel do tamanho escolhido.
const aplicarNoNavegador = () => { if (web && typeof document !== 'undefined') document.documentElement.style.zoom = String(escala); };
const avisar = () => { aplicarNoNavegador(); ouvintes.forEach((f) => f()); };
aplicarNoNavegador();

(async () => {
  try {
    const v = Number(web ? globalThis.localStorage?.getItem(CHAVE) : await SecureStore.getItemAsync(CHAVE));
    if (OPCOES.some((o) => o.valor === v) && v !== escala) { escala = v; avisar(); }
  } catch { /* fica no normal */ }
})();

export function definirEscala(v) {
  if (!OPCOES.some((o) => o.valor === v)) return;
  escala = v; avisar();
  try { if (web) globalThis.localStorage?.setItem(CHAVE, String(v)); else SecureStore.setItemAsync(CHAVE, String(v)); } catch { /* ignora */ }
}
export const useEscala = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => escala);
