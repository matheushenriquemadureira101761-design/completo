// Relato de problema para a equipe: guarda o ÚLTIMO erro que a pessoa viu (com o número) e envia para o servidor.
import { Platform } from 'react-native';
import Constants from 'expo-constants';

// Números de erro que nascem no próprio app (o servidor numera os dele em 1001 em diante; erros novos do servidor, 20000 em diante).
export const NUMERO_DO_APP = { sem_conexao: 9001, demorou: 9002, sessao: 9003, permissao: 9004, nao_encontrado: 9005, muitas_tentativas: 9006, servidor: 9500, desconhecido: 9999, tela_travou: 9900 };
export const numeroPorStatus = (status, mensagem = '') => {
  const t = String(mensagem).toLowerCase();
  if (status === 0) return t.includes('demor') ? NUMERO_DO_APP.demorou : NUMERO_DO_APP.sem_conexao;
  if (status === 401) return NUMERO_DO_APP.sessao;
  if (status === 403) return NUMERO_DO_APP.permissao;
  if (status === 404) return NUMERO_DO_APP.nao_encontrado;
  if (status === 429) return NUMERO_DO_APP.muitas_tentativas;
  if (status >= 500) return NUMERO_DO_APP.servidor;
  return NUMERO_DO_APP.desconhecido;
};

let ultimo = null;
let tela = '';
export const lerUltimoErro = () => ultimo;
export const guardarUltimoErro = (e) => { ultimo = { ...e, quando: Date.now() }; };
export const definirTela = (t) => { tela = String(t ?? ''); };

/** Envia o relato. `extra` pode trazer a descrição escrita pela pessoa; sem `erro`, usa o último erro visto (se houver). */
export async function enviarRelato({ erro = ultimo, descricao = '' } = {}) {
  const { api } = await import('./api');
  return api('/suporte/erros', {
    metodo: 'POST',
    corpo: {
      numero: erro?.numero, codigo: erro?.codigo, status: erro?.status || undefined, mensagem: erro?.mensagem,
      tela: erro?.tela || tela, plataforma: Platform.OS, versao: Constants.expoConfig?.version, descricao,
    },
  });
}
