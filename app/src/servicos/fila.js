// Fila de envio sem internet: a mensagem de texto fica guardada e sai sozinha quando a rede volta.
// Cada item leva uma chave de envio; se o servidor já tiver recebido (resposta perdida), ele não duplica.
// No navegador a fila sobrevive ao fechar a aba; no celular vale enquanto o app estiver aberto.
import { api } from './api';
import { aoSair } from './offline';

const CHAVE = 'agrovinc-fila-envio';
const disco = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } })();
let itens = (() => { try { return JSON.parse(disco?.getItem(CHAVE) ?? '[]'); } catch { return []; } })();
const salvar = () => { try { disco?.setItem(CHAVE, JSON.stringify(itens)); } catch { /* segue em memória */ } };
let esvaziando = false;

export const novaChave = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
export const pendentesDaConversa = (conversaId) => itens.filter((i) => String(i.conversaId) === String(conversaId));
export const limparFila = () => { itens = []; salvar(); };
aoSair.add(limparFila); // sair da conta apaga o que estava esperando para enviar

export function enfileirar(conversaId, corpo) {
  const item = { chave: novaChave(), conversaId: String(conversaId), corpo, em: new Date().toISOString() };
  itens.push(item); salvar();
  return item;
}

/** Tenta enviar o que ficou parado. Devolve { enviados, recusados: [{item, motivo}] }. Para na primeira falha de rede. */
export async function esvaziarFila() {
  const r = { enviados: 0, recusados: [] };
  if (esvaziando || !itens.length) return r;
  esvaziando = true;
  try {
    for (const item of [...itens]) {
      try {
        await api(`/conversas/${item.conversaId}/mensagens`, { metodo: 'POST', corpo: { corpo: item.corpo, chaveEnvio: item.chave } });
        itens = itens.filter((i) => i.chave !== item.chave); r.enviados += 1;
      } catch (e) {
        if (e.status === 0) break; // ainda sem rede
        if (e.status === 401) break; // sessão caiu: mantém para depois do login
        itens = itens.filter((i) => i.chave !== item.chave); r.recusados.push({ item, motivo: e.message });
      }
    }
  } finally { salvar(); esvaziando = false; }
  return r;
}
