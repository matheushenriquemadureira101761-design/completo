import { flagsDoPerfil } from '../lib/perfil.js';
import { validarTextos } from './perfil.js';
import { cancelarCobrancaAutomatica } from './pagamento/index.js';
import { consulta, transacao } from '../db.js';
import { config } from '../config.js';
import { validarCelular, celularE164, normalizarCelular, validarEmail, cidadeExiste, normalizarDocumento, validaCNPJ } from '../lib/validacao.js';
import { temPalavraProibida } from '../lib/filtro.js';
import { exigirSemContatoNoTexto } from '../lib/contato.js';
import { fusoDaCidade, agoraLocal, fimDoTeste, somarDias, formatarDataBR } from '../lib/datas.js';
import { embaralhar, conferir, resumo } from '../lib/seguranca.js';
import { ErroApp } from '../lib/erros.js';
import { usarPasse } from './codigos.js';
import { criarSessao } from './sessoes.js';
import { regras } from './regras.js';
import { enviarMensagem } from './mensagens/index.js';
import { primeiroNome } from './assinaturas.js';
import { apagarFoto } from './armazenamento.js';

export function numeroValido(whatsapp) {
  const erro = validarCelular(whatsapp);
  if (erro) throw new ErroApp(400, erro, 'celular_invalido');
  return celularE164(whatsapp);
}

/**
 * Conclui a entrada depois do código confirmado:
 * - número novo: cria a conta e começa o teste grátis de 7 dias;
 * - número que já tem conta: entra nela (e acrescenta o outro perfil, se a pessoa escolheu um diferente).
 */
export async function concluirEntrada({ passe, nome, cidade, uf, email, senha, aceiteTermos, plataforma, perfil, idade }) {
  // Usuário único: toda conta já nasce habilitada para contratar e oferecer.
  // A separação por perfil não é mais pedida no cadastro.
  return transacao(async (db) => {
    const whatsapp = await usarPasse(db, passe);
    const existente = (await db.query('SELECT * FROM usuarios WHERE whatsapp = $1 FOR UPDATE', [whatsapp])).rows[0];

    if (existente) {
      if (existente.suspenso_em) throw new ErroApp(403, 'Esta conta está suspensa por descumprir os Termos de Uso. Fale com o suporte.', 'conta_suspensa');
      // Garante que contas antigas ganhem os dois perfis (usuário único).
      if (!existente.contratante && !existente.fornecedor) { // conta sem nenhum perfil (muito antiga): libera os dois; quem já escolheu fica como está
        await db.query('UPDATE usuarios SET contratante = TRUE, fornecedor = TRUE WHERE id = $1', [existente.id]);
      }
      const token = await criarSessao(db, existente.id, plataforma);
      return { token, novo: false, usuarioId: existente.id };
    }

    const r = await regras();
    if (!r.cadastroAberto) throw new ErroApp(403, 'Os novos cadastros estão pausados por enquanto. Tente de novo mais tarde.', 'cadastro_fechado');
    if (!String(nome ?? '').trim() || String(nome).trim().length < 3) throw new ErroApp(400, 'Digite o seu nome completo.', 'nome');
    if (!uf || !cidade || !cidadeExiste(cidade, uf)) throw new ErroApp(400, 'Escolha a sua cidade na lista.', 'cidade');
    if (email && validarEmail(email)) throw new ErroApp(400, validarEmail(email), 'email');
    if (senha && String(senha).length < 6) throw new ErroApp(400, 'A senha precisa ter pelo menos 6 caracteres.', 'senha');
    // Quem se cadastra escolhe UM lado. "Os dois" é do Plano Pró e só se muda de dentro do app, depois do cadastro.
    if (!perfil) throw new ErroApp(400, 'Escolha o que você quer fazer: oferecer serviço ou precisar de serviço.', 'perfil');
    if (perfil === 'ambos') throw new ErroApp(403, 'Fazer os dois é do Plano Pró. Escolha um lado agora; com o Pró, você muda dentro do app.', 'perfil_ambos_pro');
    const anos = Number(idade);
    if (!Number.isInteger(anos) || anos < 1 || anos > 120) throw new ErroApp(400, 'Digite a sua idade, só números.', 'idade');
    if (anos < 18) throw new ErroApp(400, 'O AGROVINC é para maiores de 18 anos.', 'menor_de_idade');
    if (aceiteTermos !== true) throw new ErroApp(400, 'Para continuar, aceite os Termos de Uso e a Política de Privacidade.', 'termos');

    const fuso = fusoDaCidade(cidade, uf);
    const hoje = agoraLocal(fuso).data;
    // Um teste grátis por número: se esse WhatsApp já usou, a conta nasce sem teste.
    const jaTestou = (await db.query('SELECT 1 FROM testes_usados WHERE whatsapp_hash = $1', [resumo(whatsapp)])).rowCount > 0;
    const testeFim = jaTestou || r.testeDias < 1 ? somarDias(hoje, -1) : fimDoTeste(hoje, r.testeDias);

    const { rows } = await db.query(
      `INSERT INTO usuarios (whatsapp, nome, email, contratante, fornecedor, cidade, uf, fuso, senha_hash, versao_termos, aceite_termos_em, teste_inicio, teste_fim, idade)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), $11, $12, $13) RETURNING *`,
      [whatsapp, String(nome).trim(), email ? String(email).trim() : null, flagsDoPerfil(perfil).contratante, flagsDoPerfil(perfil).fornecedor,
        cidade, uf, fuso, senha ? embaralhar(senha) : null, config.versaoTermos, hoje, testeFim, anos],
    );
    await db.query('INSERT INTO testes_usados (whatsapp_hash) VALUES ($1) ON CONFLICT DO NOTHING', [resumo(whatsapp)]);
    const usuario = rows[0];
    const token = await criarSessao(db, usuario.id, plataforma);
    return { token, novo: true, usuarioId: usuario.id, usuario, jaTestou };
  }).then(async (r) => {
    if (r.novo && !r.jaTestou) {
      await enviarMensagem({ usuario: r.usuario, tipo: 'boas_vindas_teste', chave: `boas_vindas:${r.usuarioId}`,
        vars: { nome: primeiroNome(r.usuario.nome), ate: formatarDataBR(r.usuario.teste_fim, false) } });
    }
    return { token: r.token, novo: r.novo };
  });
}

const MAX_ERROS_SENHA = 5;
const BLOQUEIO_SENHA_MIN = 15;
const TEXTO_SENHA_BLOQUEADA = 'Muitas tentativas com senha errada. Por segurança, espere uns minutos ou entre com o código.';

/**
 * Entrar com senha (opcional), por exemplo num celular novo.
 * Depois de 5 erros seguidos a conta para de aceitar senha por 15 minutos (o código por WhatsApp/SMS/e-mail continua valendo).
 * Vale por conta, não só por aparelho: sem isso, alguém tentaria senhas à vontade a partir de vários aparelhos.
 */
export async function entrarComSenha({ whatsapp, senha, plataforma }) {
  const numero = numeroValido(whatsapp);
  const u = (await consulta('SELECT * FROM usuarios WHERE whatsapp = $1', [numero])).rows[0];
  const generico = () => new ErroApp(401, 'Número ou senha não conferem. Você também pode entrar com o código.', 'senha_errada');
  if (!u || !u.senha_hash) throw generico();
  if (u.senha_bloqueada_ate && new Date(u.senha_bloqueada_ate) > new Date()) throw new ErroApp(429, TEXTO_SENHA_BLOQUEADA, 'senha_bloqueada');
  if (!conferir(String(senha ?? ''), u.senha_hash)) {
    // Conta o erro de forma atômica: duas tentativas ao mesmo tempo não escapam da contagem.
    const r = (await consulta(
      `UPDATE usuarios SET senha_erros = senha_erros + 1,
              senha_bloqueada_ate = CASE WHEN senha_erros + 1 >= $2 THEN NOW() + ($3 || ' minutes')::interval ELSE senha_bloqueada_ate END
       WHERE id = $1 RETURNING senha_erros`, [u.id, MAX_ERROS_SENHA, String(BLOQUEIO_SENHA_MIN)])).rows[0];
    if (r.senha_erros >= MAX_ERROS_SENHA) {
      await consulta('UPDATE usuarios SET senha_erros = 0 WHERE id = $1', [u.id]); // recomeça a contar quando o bloqueio acabar
      throw new ErroApp(429, TEXTO_SENHA_BLOQUEADA, 'senha_bloqueada');
    }
    throw generico();
  }
  if (u.suspenso_em) throw new ErroApp(403, 'Esta conta está suspensa por descumprir os Termos de Uso. Fale com o suporte.', 'conta_suspensa');
  await consulta('UPDATE usuarios SET senha_erros = 0, senha_bloqueada_ate = NULL WHERE id = $1', [u.id]);
  return transacao(async (db) => ({ token: await criarSessao(db, u.id, plataforma) }));
}

/** Cria ou troca a senha de quem já entrou (por código). Não pede a senha antiga: quem esqueceu entra pelo código e escolhe outra. */
export async function definirSenha(usuario, { senha } = {}) {
  const s = String(senha ?? '');
  if (s.length < 6) throw new ErroApp(400, 'A senha precisa ter pelo menos 6 caracteres.', 'senha');
  if (s.length > 100) throw new ErroApp(400, 'A senha pode ter no máximo 100 caracteres.', 'senha');
  await consulta('UPDATE usuarios SET senha_hash = $2, senha_erros = 0, senha_bloqueada_ate = NULL WHERE id = $1', [usuario.id, embaralhar(s)]);
  return { ok: true, temSenha: true };
}

/** Exclusão de conta (exigência das lojas). Mantém só o resumo do número em testes_usados. */
export async function excluirConta(usuarioId) {
  // Para a cobrança automática no cartão antes de apagar (a assinatura da loja a pessoa cancela na própria loja).
  // Se não der para cancelar agora, a conta não é apagada: senão a pessoa seguiria sendo cobrada.
  try { await cancelarCobrancaAutomatica(usuarioId); } catch (e) {
    console.error(`[Conta] não cancelou o cartão do usuário ${usuarioId}: ${e.message}`);
    throw new ErroApp(502, 'Não conseguimos cancelar a cobrança no seu cartão agora. Tente excluir a conta de novo em alguns minutos.', 'cancelamento_pendente');
  }
  // As fotos (anúncios, veículos, perfil e logo) ficam fora do banco: anota os nomes ANTES de apagar a conta e apaga os arquivos depois.
  const arquivos = (await consulta(
    `SELECT f.arquivo FROM anuncio_fotos f JOIN anuncios a ON a.id = f.anuncio_id WHERE a.fornecedor_id = $1
     UNION ALL SELECT f.arquivo FROM veiculo_fotos f JOIN veiculos v ON v.id = f.veiculo_id WHERE v.dono_id = $1
     UNION ALL SELECT arquivo FROM perfil_fotos WHERE usuario_id = $1
     UNION ALL SELECT logo FROM usuarios WHERE id = $1 AND logo IS NOT NULL`, [usuarioId])).rows.map((r) => r.arquivo);
  await consulta('DELETE FROM usuarios WHERE id = $1', [usuarioId]);
  for (const a of arquivos) await apagarFoto(a).catch((e) => console.error(`[Conta] não apagou a foto ${a}: ${e.message}`));
}

/** O titular edita ocupação, CNPJ (opcional) e telefone de contato. O número do WhatsApp (que é o login) muda só com código de confirmação. */
export async function atualizarPerfil(usuario, { profissao, cnpj, telefone, nomeEmpresa, sobre }) {
  const campos = { ...validarTextos({ nomeEmpresa, sobre }) };
  if (profissao !== undefined) {
    const p = String(profissao ?? '').trim().replace(/\s+/g, ' ');
    if (p.length > 40) throw new ErroApp(400, 'A ocupação pode ter no máximo 40 letras. Ex.: Transportadora.', 'profissao');
    if (p && temPalavraProibida(p)) throw new ErroApp(400, 'Esse texto tem palavras que não são permitidas.', 'palavra_proibida');
    exigirSemContatoNoTexto(p);
    campos.profissao = p || null;
  }
  if (cnpj !== undefined) {
    const c = normalizarDocumento(cnpj);
    if (c && (c.length !== 14 || !validaCNPJ(c))) throw new ErroApp(400, 'CNPJ inválido. Confira os 14 caracteres ou deixe em branco.', 'cnpj');
    campos.cnpj = c || null; // CNPJ é opcional; vazio apaga
  }
  if (telefone !== undefined) {
    if (telefone === null || String(telefone).trim() === '') campos.telefone = null;
    else {
      const erro = validarCelular(telefone);
      if (erro) throw new ErroApp(400, erro, 'telefone');
      campos.telefone = normalizarCelular(telefone);
    }
  }
  const nomes = Object.keys(campos);
  if (nomes.length) {
    await consulta(`UPDATE usuarios SET ${nomes.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`, [usuario.id, ...nomes.map((c) => campos[c])]);
  }
  return perfilPublico({ ...usuario, ...campos });
}

/** A pessoa troca o que faz na plataforma (oferece / precisa / ambos). Não apaga nada do que ela já publicou. */
export async function definirPerfil(usuario, perfil) {
  if (!['oferece', 'precisa', 'ambos'].includes(perfil)) flagsDoPerfil('invalido'); // lança o erro com a mensagem certa
  if (perfil === 'ambos') {
    const { planoDo } = await import('./assinaturas.js');
    if ((await planoDo(usuario)) !== 'pro') throw new ErroApp(403, 'Fazer os dois é do Plano Pró, para empresas que oferecem e também contratam. Conheça o Plano Pró.', 'perfil_ambos_pro');
  }
  const f = flagsDoPerfil(perfil);
  await consulta('UPDATE usuarios SET contratante = $2, fornecedor = $3 WHERE id = $1', [usuario.id, f.contratante, f.fornecedor]);
  return { contratante: f.contratante, fornecedor: f.fornecedor };
}

export function perfilPublico(u) {
  return {
    id: u.id, nome: u.nome, primeiroNome: primeiroNome(u.nome), whatsapp: u.whatsapp, email: u.email,
    profissao: u.profissao ?? null, cnpj: u.cnpj ?? null, telefone: u.telefone ?? null, // dados do próprio titular (nunca CPF)
    contratante: u.contratante, fornecedor: u.fornecedor, cidade: u.cidade, uf: u.uf, idade: u.idade ?? null,
    nomeEmpresa: u.nome_empresa ?? null, sobre: u.sobre ?? null,
    temSenha: Boolean(u.senha_hash), testeFim: u.teste_fim, testeFimBR: formatarDataBR(u.teste_fim, false),
  };
}
