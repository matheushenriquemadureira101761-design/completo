// Busca no servidor a aparência escolhida pela equipe (cores, letras, modelo da tela inicial) e aplica ANTES das telas carregarem.
// Guarda a última escolha no aparelho: nas próximas aberturas ela já vale mesmo sem internet. Se nada der certo, fica a aparência de fábrica.
import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { API_URL } from './api';
import { aplicarAparencia } from '../tema';
import { aplicarTextos } from './textos';

const NOME = 'agrovinc-aparencia';

async function lerCache() {
  try {
    if (Platform.OS === 'web') { const t = globalThis.localStorage?.getItem(NOME); return t ? JSON.parse(t) : null; }
    const arq = new File(Paths.document, NOME + '.json');
    return arq.exists ? JSON.parse(await arq.text()) : null;
  } catch { return null; }
}
async function guardarCache(ap) {
  try {
    const t = JSON.stringify(ap);
    if (Platform.OS === 'web') { globalThis.localStorage?.setItem(NOME, t); return; }
    const arq = new File(Paths.document, NOME + '.json');
    if (!arq.exists) arq.create();
    arq.write(t);
  } catch { /* sem espaço ou sem permissão: segue sem guardar */ }
}

async function buscar() {
  const r = await fetch(`${API_URL}/aparencia`, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('aparencia ' + r.status);
  const ap = await r.json();
  if (!ap?.cores) throw new Error('resposta inesperada');
  await guardarCache(ap);
  return ap;
}

/** Espera pouco pelo servidor (mais se ainda não há nada guardado) para a abertura do app não ficar lenta. */
export async function carregarAparencia() {
  const guardada = await lerCache();
  let ap = guardada;
  try {
    ap = await Promise.race([buscar(), new Promise((_ok, no) => setTimeout(() => no(new Error('demorou')), guardada ? 1200 : 2500))]);
  } catch { /* usa a guardada (se houver) ou a de fábrica */ }
  aplicarAparencia(ap);
  aplicarTextos(ap?.textos);
  return ap;
}
