// Filtro de contato do chat: barra telefone, e-mail, link e perfis de rede social.
// Roda no servidor (o app pode ser alterado por quem quiser), é função pura e tenta NÃO barrar números legítimos
// da negociação: valores em reais, quantidades, medidas, placas e horários.
// Nenhum filtro impede toda evasão: as mensagens barradas ficam guardadas para a equipe revisar falsos positivos.
import { normalizarTexto } from './validacao.js';
import { DDDS_VALIDOS } from './dadosBrasil.js';
import { ErroApp } from './erros.js';

const DIGITO_POR_EXTENSO = { zero: '0', um: '1', uma: '1', dois: '2', duas: '2', tres: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9' };
const DEZ_A_DEZENOVE = { dez: '10', onze: '11', doze: '12', treze: '13', catorze: '14', quatorze: '14', quinze: '15', dezesseis: '16', dezessete: '17', dezoito: '18', dezenove: '19' };
const DEZENAS = { vinte: '2', trinta: '3', quarenta: '4', cinquenta: '5', sessenta: '6', setenta: '7', oitenta: '8', noventa: '9' };
const SEPARADOR = /^[\s().\-_/,*+·•|:;~]*$/;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };

/**
 * Deixa o texto como um humano o lê: números em emoji ("6️⃣"), de largura cheia ("６６") e letras trocadas por número ("n0ve", "d01s")
 * viram o que parecem; "R$" some (dinheiro picado não esconde telefone); acentos saem.
 */
export function textoComoSeLe(texto) {
  let t = String(texto ?? '').normalize('NFKC');
  t = t.replace(/([0-9])\uFE0F?\u20E3/g, '$1');            // 6️⃣ -> 6
  t = t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  t = t.replace(/r\s*\$/g, ' ');                              // "R$ 66,99 R$ 99,91" -> só os números
  // palavras com número no meio (n0ve, d01s, qu4tr0): troca os números por letras e vê se virou número por extenso
  t = t.replace(/[a-z0-9@$]*[a-z][a-z0-9@$]*|[a-z0-9@$]*[a-z0-9][a-z0-9@$]*/g, (w) => {
    if (!/[a-z]/.test(w) || !/[0-9@$]/.test(w)) return w;
    const letras = w.replace(/[0-9@$]/g, (c) => LEET[c] ?? c);
    return DIGITO_POR_EXTENSO[letras] !== undefined || DEZ_A_DEZENOVE[letras] || DEZENAS[letras] ? letras : w;
  });
  return t;
}

/** Junta dígitos e números escritos por extenso que aparecem em sequência ("9 9 9 nove nove 1 2", "noventa e nove"). */
function sequenciasDeDigitos(texto) {
  const pedacos = textoComoSeLe(texto).match(/\d+|[a-z]+|[^\da-z]+/g) ?? [];
  const sequencias = [];
  let atual = { digitos: '', bruto: '' };
  const fechar = () => { if (atual.digitos) sequencias.push(atual); atual = { digitos: '', bruto: '' }; };
  for (let i = 0; i < pedacos.length; i++) {
    const p = pedacos[i];
    if (/^\d+$/.test(p)) { atual.digitos += p; atual.bruto += p; }
    else if (DIGITO_POR_EXTENSO[p] !== undefined) { atual.digitos += DIGITO_POR_EXTENSO[p]; atual.bruto += p; }
    else if (DEZ_A_DEZENOVE[p]) { atual.digitos += DEZ_A_DEZENOVE[p]; atual.bruto += p; }
    else if (DEZENAS[p]) {
      // "noventa e nove" = 99; "noventa" sozinho = 90
      const unidade = pedacos[i + 1] && /^\s+$/.test(pedacos[i + 1]) && pedacos[i + 2] === 'e' && /^\s+$/.test(pedacos[i + 3] ?? '') ? DIGITO_POR_EXTENSO[pedacos[i + 4]] : undefined;
      if (unidade !== undefined && unidade !== '0') { atual.digitos += DEZENAS[p] + unidade; atual.bruto += p; i += 4; } else { atual.digitos += `${DEZENAS[p]}0`; atual.bruto += p; }
    }
    else if (SEPARADOR.test(p) && atual.digitos) atual.bruto += p;
    else fechar(); // qualquer outra palavra no meio encerra a sequência
  }
  fechar();
  return sequencias;
}

/** O número parece dinheiro ou quantidade com separador de milhar ("1.500.000.000", "15.000,00")? */
const pareceQuantidade = (bruto) => /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(bruto.trim()) || /^\d+,\d{1,2}$/.test(bruto.trim());

/** DDD válido + 8 dígitos (fixo, começa com 2 a 5) ou 9 + 8 dígitos (celular), com ou sem +55. */
function pareceTelefone(digitos) {
  let d = digitos;
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return false;
  if (!DDDS_VALIDOS.includes(Number(d.slice(0, 2)))) return false;
  if (d.length === 11 && d[2] !== '9') return false;
  if (d.length === 10 && !'2345'.includes(d[2])) return false; // telefone fixo começa com 2, 3, 4 ou 5
  if (/^(\d)\1+$/.test(d.slice(2))) return false; // 0000000000: não é telefone
  return true;
}

/** Algum trecho que TERMINA nos últimos dígitos forma um telefone? (usado para números mandados em pedaços) */
function terminaEmTelefone(digitos) {
  for (const n of [13, 12, 11, 10]) if (digitos.length >= n && pareceTelefone(digitos.slice(-n))) return true;
  return false;
}

/** A mensagem é quase só número? ("66", "99999 1234", "noventa e nove") */
function ehSoNumero(texto) {
  const letras = textoComoSeLe(texto).replace(/\d+/g, ' ').match(/[a-z]+/g) ?? [];
  const sobra = letras.filter((w) => !(DIGITO_POR_EXTENSO[w] !== undefined || DEZ_A_DEZENOVE[w] || DEZENAS[w] || w === 'e'));
  return sobra.length === 0;
}

/**
 * Telefone mandado em pedaços: olha as últimas mensagens da MESMA pessoa (só as que são quase só número) junto com a de agora.
 * "66" + "99999" + "1234" em três mensagens forma um telefone; "15", "800" e "20" não.
 */
export function analisarSequencia(anteriores, atual) {
  if (!ehSoNumero(atual)) return { bloqueado: false, motivo: null };
  const grupos = [...anteriores, atual].filter((t) => ehSoNumero(t)).slice(-8);
  const digitos = grupos.map((t) => sequenciasDeDigitos(t).map((s) => s.digitos).join('')).join('');
  const dosAtual = sequenciasDeDigitos(atual).map((s) => s.digitos).join('');
  if (dosAtual && digitos.length > dosAtual.length && terminaEmTelefone(digitos)) return { bloqueado: true, motivo: 'telefone' };
  return { bloqueado: false, motivo: null };
}

const EMAIL = /[a-z0-9._%+-]+\s*(?:@|\barroba\b)\s*[a-z0-9-]+\s*(?:\.|\bponto\b)\s*(?:com|net|org|br|gmail|hotmail|outlook)/;
const LINK = /(?:https?:\/\/|www\.|wa\.me|t\.me|instagram\.com|facebook\.com|tiktok\.com|bit\.ly)/;
const USUARIO = /(?:^|\s)@[a-z0-9._]{3,}/;
// Só nomes de aplicativos de contato. Palavras comuns como "pix", "face" ou "doc" ficam de fora para não barrar conversa normal.
const APP_DE_CONTATO = /\b(?:whatsapp|whatsap|whats|watsap|zap|zapzap|telegram|signal|instagram|insta|messenger)\b/;
const PEDIDO_DE_CONTATO = /\b(?:meu|teu|seu)\s+(?:numero|telefone|celular|cel|contato)\b|\bme\s+(?:liga|chama\s+(?:fora|no))\b|\bfora\s+d[oa]\s+(?:app|aplicativo|plataforma)\b/;

/**
 * Decide se a mensagem tenta levar a conversa para fora do app.
 * Devolve `{ bloqueado, motivo }` com motivo em: telefone, email, link, usuario, aplicativo, pedido_de_contato.
 */
export function analisarContato(texto) {
  const original = String(texto ?? '');
  if (!original.trim()) return { bloqueado: false, motivo: null };
  const minusculo = original.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  if (LINK.test(minusculo)) return { bloqueado: true, motivo: 'link' };
  if (EMAIL.test(minusculo)) return { bloqueado: true, motivo: 'email' };
  if (USUARIO.test(` ${minusculo}`)) return { bloqueado: true, motivo: 'usuario' };
  for (const s of sequenciasDeDigitos(original)) {
    if (s.digitos.length >= 10 && !pareceQuantidade(s.bruto) && pareceTelefone(s.digitos)) return { bloqueado: true, motivo: 'telefone' };
  }
  if (APP_DE_CONTATO.test(normalizarTexto(original))) return { bloqueado: true, motivo: 'aplicativo' };
  if (PEDIDO_DE_CONTATO.test(minusculo)) return { bloqueado: true, motivo: 'pedido_de_contato' };
  return { bloqueado: false, motivo: null };
}

export const TEXTO_DO_BLOQUEIO = {
  telefone: 'Não dá para enviar números de telefone neste chat. Conversem por aqui; o WhatsApp é liberado no Plano Básico.',
  email: 'Não dá para enviar e-mails neste chat. Conversem por aqui.',
  link: 'Links não são permitidos neste chat.',
  usuario: 'Perfis de redes sociais não podem ser enviados neste chat.',
  aplicativo: 'Combine tudo por aqui. Conversas em outros aplicativos são liberadas no Plano Básico.',
  pedido_de_contato: 'Combine tudo por aqui. O contato por WhatsApp é liberado no Plano Básico.',
};

export const TEXTO_CONTATO_NO_TEXTO = 'Não coloque telefone, e-mail, link ou rede social neste texto. Quem quiser falar com você usa o chat do app, e o WhatsApp é liberado no Plano Básico.';

/**
 * Textos que TODO MUNDO lê (título e descrição do anúncio, perfil, avaliação, pedido "Preciso de..."): contato fora do app nunca passa,
 * senão o número no texto do anúncio faria o papel do WhatsApp do Plano Básico de graça.
 */
export function exigirSemContatoNoTexto(...textos) {
  for (const t of textos) {
    if (!t) continue;
    const r = analisarContato(t);
    if (r.bloqueado) throw new ErroApp(400, TEXTO_CONTATO_NO_TEXTO, 'contato_no_texto', { motivo: r.motivo });
  }
}
