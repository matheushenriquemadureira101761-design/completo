// Tamanho das letras escolhido pela pessoa (dentro do app, além do tamanho do sistema do celular).
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const OPCOES = [{ valor: 1, nome: 'Normal' }, { valor: 1.2, nome: 'Grande' }, { valor: 1.4, nome: 'Bem grande' }];
const CHAVE = 'agrovinc_letras';
const web = Platform.OS === 'web';
let escala = 1;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f());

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
