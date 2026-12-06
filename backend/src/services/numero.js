// Troca do número de WhatsApp (que também é o login). Só vale depois de confirmar um código enviado AO NÚMERO NOVO.
import { consulta, transacao } from '../db.js';
import { ErroApp } from '../lib/erros.js';
import { resumo } from '../lib/seguranca.js';
import { pedirCodigo, verificarCodigo, usarPasse } from './codigos.js';
import { numeroValido } from './usuarios.js';
import { enviarPush } from './mensagens/push.js';

async function exigirLivre(usuario, whatsapp) {
  if (whatsapp === usuario.whatsapp) throw new ErroApp(400, 'Esse já é o seu número.', 'mesmo_numero');
  const dono = (await consulta('SELECT id FROM usuarios WHERE whatsapp = $1', [whatsapp])).rows[0];
  if (dono) throw new ErroApp(409, 'Esse número já está em uso em outra conta.', 'numero_em_uso');
}

/** 1) Manda o código para o número novo. */
export async function pedirCodigoDoNumeroNovo(usuario, { whatsapp, canal = 'whatsapp' }, ip) {
  const novo = numeroValido(whatsapp);
  await exigirLivre(usuario, novo);
  if (!['whatsapp', 'sms'].includes(canal)) throw new ErroApp(400, 'Escolha WhatsApp ou SMS.', 'canal');
  const r = await pedirCodigo({ whatsapp: novo, canal, ip });
  return { ...r, numero: novo };
}

/** 2) Confere o código; só então o número é trocado. As outras sessões são encerradas e o número antigo é avisado. */
export async function trocarNumero(usuario, { whatsapp, codigo }, tokenAtual) {
  const novo = numeroValido(whatsapp);
  await exigirLivre(usuario, novo);
  const passe = await verificarCodigo({ whatsapp: novo, codigo: String(codigo ?? '').replace(/\D/g, '') });
  const antigo = usuario.whatsapp;
  await transacao(async (db) => {
    const confirmado = await usarPasse(db, passe);
    if (confirmado !== novo) throw new ErroApp(400, 'O código é de outro número.', 'passe_invalido');
    const livre = (await db.query('SELECT id FROM usuarios WHERE whatsapp = $1 FOR UPDATE', [novo])).rows[0];
    if (livre) throw new ErroApp(409, 'Esse número já está em uso em outra conta.', 'numero_em_uso');
    await db.query('UPDATE usuarios SET whatsapp = $2 WHERE id = $1', [usuario.id, novo]);
    // Segurança: quem tinha entrado com o número antigo em outro aparelho sai; este aparelho continua.
    await db.query('UPDATE sessoes SET encerrada_em = NOW() WHERE usuario_id = $1 AND encerrada_em IS NULL AND token_hash <> $2', [usuario.id, resumo(tokenAtual ?? '')]);
  });
  await enviarPush(usuario.id, { titulo: 'Número de WhatsApp trocado', corpo: `Seu número agora termina em ${novo.slice(-4)}. Se não foi você, fale com o suporte.`, dados: { tipo: 'seguranca' } }).catch(() => {});
  return { ok: true, whatsapp: novo, antigoTerminaEm: antigo.slice(-4) };
}
