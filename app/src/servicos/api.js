// Comunicação com o servidor. Para testar no celular, defina EXPO_PUBLIC_API_URL com o IP do computador
// (ex.: EXPO_PUBLIC_API_URL=http://192.168.0.10:3333 no arquivo .env do app).
import { obterToken, lerCidadeVisitante } from './sessao';
import { guardar, lembrar, definirSemRede } from './offline';
import { numeroPorStatus, guardarUltimoErro } from './relato';

// No app publicado, se faltar a variável na hora de gerar a versão, usa o servidor de verdade (nunca "localhost", que deixaria o app sem funcionar).
// Na versão web servida pelo próprio servidor (/app), a API é o mesmo endereço da página.
const ORIGEM_WEB = typeof window !== 'undefined' && window.location?.origin && !__DEV__ ? window.location.origin : '';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || ORIGEM_WEB || (__DEV__ ? 'http://localhost:3333' : 'https://api.agrovinc.com.br')).replace(/\/$/, '');

// MODO DEMO: liberado para testar o layout sem precisar de backend real (só em desenvolvimento).
// Qualquer pessoa consegue cadastrar/entrar. Para usar o servidor de verdade no desenvolvimento, defina
// EXPO_PUBLIC_MODO_DEMO=false no .env do app. Nos aplicativos publicados nas lojas, o modo demo NUNCA liga.
const MODO_DEMO = __DEV__ && process.env.EXPO_PUBLIC_MODO_DEMO !== 'false';

// Todo erro mostrado na tela leva o NÚMERO dele ("Erro 1042"): a pessoa manda esse número para a equipe e fica fácil achar o problema.
export class ErroApi extends Error {
  constructor(mensagem, status, dados) {
    const numero = Number(dados?.numero) || numeroPorStatus(status, mensagem);
    super(`${mensagem} (Erro ${numero})`);
    this.status = status; this.dados = dados; this.numero = numero; this.mensagemSimples = mensagem;
    guardarUltimoErro({ numero, codigo: dados?.codigo, status, mensagem });
  }
}

// Traduz mensagens técnicas comuns (em inglês) para algo que o usuário entenda.
function traduzirErro(msg, status) {
  const t = String(msg ?? '').toLowerCase();
  if (t.includes('network request failed') || t.includes('failed to fetch') || t.includes('load failed')) return 'Sem conexão com o servidor. Verifique sua internet.';
  if (t.includes('timeout') || t.includes('aborted')) return 'A conexão demorou demais. Tente de novo.';
  // O servidor da AGROVINC sempre responde em português, com uma mensagem pronta para a tela ("Número ou senha não conferem",
  // "Seu acesso está pausado"...). Se ela veio, vale mais do que um texto genérico pelo número do erro.
  if (msg && status !== 0) return msg;
  if (status === 401 || t.includes('unauthorized')) return 'Sua sessão expirou. Entre de novo.';
  if (status === 403 || t.includes('forbidden')) return 'Você não tem permissão para isso.';
  if (status === 404 || t.includes('not found')) return 'O que você procurou não foi encontrado.';
  if (status === 429 || t.includes('too many')) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
  if (status >= 500) return 'Nosso servidor está com problemas. Tente de novo em alguns instantes.';
  return msg || 'Algo deu errado. Tente de novo em alguns instantes.';
}

// Simula respostas do servidor no próprio navegador (só para teste de layout).
function respostaDemo(caminho, corpo) {
  if (caminho === '/auth/codigo') return { canal: corpo?.canal || 'whatsapp', digitos: 6, esperaSeg: 0 };
  if (caminho === '/auth/verificar') return { passe: 'demo-passe' };
  if (caminho === '/auth/concluir') return { token: 'demo-token', novo: true };
  if (caminho === '/auth/senha') return { token: 'demo-token' };
  if (caminho === '/auth/sair') return { ok: true };
  if (caminho === '/me/senha') return { ok: true };
  if (caminho === '/me') return { usuario: { nome: 'Visitante', whatsapp: '5566999999999', cidade: 'Nova Xavantina', uf: 'MT', temSenha: false }, situacao: { estado: 'teste', diasRestantes: 7, valor: '44,90' }, plano: 'gratuito', planoNome: 'Gratuito', limites: { ofertasAtivas: 3, pedidosAtivos: 3 }, calculadoraFrete: true, uso: { ofertasAtivas: 0, pedidosAtivos: 0 } };
  if (caminho.startsWith('/veiculos') || caminho.startsWith('/operacoes')) return { itens: [] };
  if (caminho.startsWith('/me/verificacao')) return { verificado: false, ultima: null };
  if (caminho.startsWith('/demandas')) return { itens: [] };
  if (caminho.startsWith('/notificacoes')) return { naoLidas: 0, itens: [] };
  if (caminho.startsWith('/favoritos')) return { itens: [] };
  if (caminho === '/conversas' || caminho.startsWith('/estrada') || caminho.startsWith('/cargas')) return { itens: [] };
  if (caminho.startsWith('/anuncios')) return { itens: [], total: 0 };
  if (caminho.startsWith('/assinatura')) return { status: 'teste', diasRestantes: 7 };
  return { ok: true };
}

// Código de acesso devolvido pelo servidor de TESTE (vazio em produção).
let codigoDeTeste = null;
export const lerCodigoDeTeste = () => codigoDeTeste;

export async function api(caminho, { metodo = 'GET', corpo, autenticado = true } = {}) {
  if (MODO_DEMO) {
    await new Promise((r) => setTimeout(r, 200));
    return respostaDemo(caminho, corpo);
  }
  const token = autenticado ? await obterToken() : null;
  // Sem conta, só dá para LER anúncios, e o servidor precisa saber a cidade da pessoa.
  if (!token && metodo === 'GET' && /^\/(anuncios(\/\d+)?|guia)(\?|$)/.test(caminho)) {
    const c = await lerCidadeVisitante();
    if (c) caminho += `${caminho.includes('?') ? '&' : '?'}cidade=${encodeURIComponent(c.nome)}&uf=${c.uf}`;
  }
  const controle = new AbortController();
  const tempo = setTimeout(() => controle.abort(), 20000);
  let r;
  try {
    r = await fetch(API_URL + caminho, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: controle.signal,
    });
  } catch (err) {
    // Sem rede: consultas devolvem a última resposta guardada (se houver); envios falham com aviso claro.
    const antiga = metodo === 'GET' && !String(caminho).startsWith('/auth') ? lembrar(`${token ? 'u' : 'v'}:${caminho}`) : undefined;
    definirSemRede(true);
    if (antiga !== undefined) return antiga;
    throw new ErroApi(traduzirErro(err?.message, 0), 0);
  } finally {
    clearTimeout(tempo);
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErroApi(traduzirErro(dados.erro, r.status), r.status, dados);
  // Só o servidor em MODO_TESTE devolve o código na resposta (nunca em produção). Guardamos para a tela do código mostrar.
  if (caminho === '/auth/codigo') codigoDeTeste = dados._codigoTeste ? String(dados._codigoTeste) : null;
  if (metodo === 'GET' && !caminho.startsWith('/auth') && !caminho.startsWith('/me/verificacao')) guardar(`${token ? 'u' : 'v'}:${caminho}`, dados);
  return dados;
}
