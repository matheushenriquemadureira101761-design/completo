// Páginas públicas que as lojas (Google Play e App Store) exigem ter num endereço da internet:
// Termos de Uso, Política de Privacidade, Suporte e como excluir a conta. Sem login, sem nada para instalar.
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ARQUIVO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'conteudo', 'termos.json');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function blocos() {
  try { return JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')); } catch { return []; }
}

const ESTILO = `
:root{--fundo:#F5F3EC;--texto:#1B2B22;--suave:#44554B;--verde:#0F3D2E;--ouro:#C9A44C;--borda:#DAD5C6}
*{box-sizing:border-box}
body{margin:0;background:var(--fundo);color:var(--texto);font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;line-height:1.65;-webkit-text-size-adjust:100%}
header{background:var(--verde);color:#fff;padding:22px 20px}
header a{color:#fff;text-decoration:none;font-family:Georgia,serif;font-weight:700;font-size:22px;letter-spacing:.5px}
main{max-width:760px;margin:0 auto;padding:24px 20px 56px}
h1{font-family:Georgia,serif;font-size:26px;line-height:1.25;margin:8px 0 14px;color:var(--verde)}
h2{font-size:18px;margin:26px 0 6px;color:var(--verde)}
p,li{font-size:16px;color:var(--suave)}
ul{padding-left:22px}
a{color:var(--verde)}
nav.rodape{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:36px;padding-top:16px;border-top:1px solid var(--borda);font-size:14px}
.caixa{background:#fff;border:1px solid var(--borda);border-radius:14px;padding:14px 16px;margin:14px 0}
`;

function pagina(titulo, miolo) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · AGROVINC</title><style>${ESTILO}</style></head>
<body><header><a href="/suporte">AGROVINC</a></header><main>${miolo}
<nav class="rodape" aria-label="Páginas da AGROVINC"><a href="/termos">Termos de Uso</a><a href="/privacidade">Política de Privacidade</a><a href="/excluir-conta">Excluir minha conta</a><a href="/suporte">Suporte</a></nav>
</main></body></html>`;
}

function html(b) {
  if (b.t === 'h1') return `<h1>${esc(b.x)}</h1>`;
  if (b.t === 'h2') return `<h2>${esc(b.x)}</h2>`;
  if (b.t === 'bullet') return `<ul><li>${esc(b.x)}</li></ul>`;
  return `<p>${esc(b.x)}</p>`;
}

/** Os termos e a privacidade ficam num mesmo texto no app; aqui cada página mostra a sua metade. */
function parte(qual) {
  const todos = blocos();
  const corte = todos.findIndex((b, i) => i > 0 && b.t === 'h1');
  const lista = qual === 'termos' ? todos.slice(0, corte < 0 ? todos.length : corte) : (corte < 0 ? [] : todos.slice(corte));
  return lista.map(html).join('\n').replace(/<\/ul>\s*<ul>/g, '');
}

function contato() {
  const email = (process.env.SUPORTE_EMAIL || '').trim();
  const zap = (process.env.SUPORTE_WHATSAPP || '').replace(/\D/g, '');
  const linhas = [];
  if (email) linhas.push(`E-mail: <a href="mailto:${esc(email)}">${esc(email)}</a>`);
  if (zap) linhas.push(`WhatsApp: <a href="https://wa.me/${esc(zap)}">${esc(zap)}</a>`);
  return linhas.length ? linhas.join('<br>') : 'Canal de contato em definição.';
}

export const rotasPaginas = Router();
const enviar = (res, titulo, miolo) => res.set('Cache-Control', 'public, max-age=300').type('html').send(pagina(titulo, miolo));
rotasPaginas.get('/termos', (_req, res) => enviar(res, 'Termos de Uso', parte('termos')));
rotasPaginas.get('/privacidade', (_req, res) => enviar(res, 'Política de Privacidade', parte('privacidade')));
rotasPaginas.get('/suporte', (_req, res) => enviar(res, 'Suporte', `
<h1>Suporte AGROVINC</h1>
<p>A AGROVINC conecta quem tem máquina, implemento, frete ou serviço rural a quem precisa contratar. Precisa de ajuda com a conta, com um anúncio ou com uma denúncia? Fale com a gente:</p>
<div class="caixa"><p>${contato()}</p></div>
<p>Para denunciar um anúncio ou uma pessoa, use o botão "Denunciar" dentro do aplicativo: a nossa equipe analisa em até 24 horas.</p>`));
rotasPaginas.get('/excluir-conta', (_req, res) => enviar(res, 'Excluir minha conta', `
<h1>Como excluir a sua conta AGROVINC</h1>
<h2>Pelo aplicativo (mais rápido)</h2>
<p>Abra o aplicativo, entre na aba <strong>Conta</strong>, toque em <strong>Excluir minha conta</strong> e confirme. A conta, os anúncios, as fotos, as conversas e o histórico são apagados na hora e não podem ser recuperados.</p>
<h2>Sem acesso ao aplicativo</h2>
<p>Peça a exclusão pelo nosso canal de contato, informando o número de WhatsApp ou o e-mail do cadastro. Respondemos nos prazos da LGPD.</p>
<div class="caixa"><p>${contato()}</p></div>
<h2>O que acontece com os seus dados</h2>
<p>Apagamos do nosso sistema os seus dados pessoais, anúncios, fotos, conversas, avaliações e o histórico de pagamentos. Se você assina pela Google Play ou pela App Store, cancele também a assinatura nas configurações da loja: excluir a conta não cancela a cobrança da loja.</p>`));
