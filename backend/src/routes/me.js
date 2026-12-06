import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { perfilPublico, excluirConta, atualizarPerfil, definirSenha, definirPerfil } from '../services/usuarios.js';
import { PLANOS } from '../lib/planos.js';
import { regras, limitesDoPlano } from '../services/regras.js';
import { usoDoPlano } from '../services/limites.js';
import { situacaoDo, planoDo, valorBR, valorProBR } from '../services/assinaturas.js';
import { empresaDoUsuario } from '../services/frota.js';
import { exportarDados } from '../services/conta.js';
import { pedirCodigoDoNumeroNovo, trocarNumero } from '../services/numero.js';
import * as V from '../services/verificacao.js';
import * as Perfil from '../services/perfil.js';
import { consulta } from '../db.js';
import { ErroApp } from '../lib/erros.js';

export const rotasMe = Router();
rotasMe.use(exigirLogin);

// O app chama ao abrir: mostra o plano atual (Gratuito é para sempre; Básico/Pró liberam mais) e o aviso do teste ou do vencimento.
rotasMe.get('/', async (req, res) => {
  let situacao = await situacaoDo(req.usuario);
  const plano = await planoDo(req.usuario); // inclui o Pró liberado pela equipe
  const r = await regras();
  // Pró liberado pela equipe não é bloqueado por fim de teste grátis nem por falta de assinatura paga.
  if (plano === 'pro' && !situacao.acesso) situacao = { ...situacao, estado: 'ativa', acesso: true, vencimento: req.usuario.pro_ate };
  res.json({ usuario: perfilPublico(req.usuario), situacao, plano, planoNome: PLANOS[plano].nome, limites: limitesDoPlano(plano, r, PLANOS), regras: { testeDias: r.testeDias, limitesGratuito: { ofertasAtivas: r.limiteOfertas, pedidosAtivos: r.limitePedidos }, midiaNoGratuito: r.midiaNoGratuito }, calculadoraFrete: PLANOS[plano].calculadora, precos: { basico: valorBR(), pro: valorProBR() }, uso: await usoDoPlano(req.usuario.id), frota: (await empresaDoUsuario(req.usuario))?.papel ?? null });
});

// O titular atualiza ocupação, CNPJ (opcional) e telefone de contato.
rotasMe.post('/papel', async (req, res) => res.json(await definirPerfil(req.usuario, req.body?.perfil)));
rotasMe.patch('/', async (req, res) => res.json({ usuario: await atualizarPerfil(req.usuario, req.body ?? {}) }));

// Criar ou trocar a senha (opcional): a pessoa já está logada, então não precisa da senha antiga.
rotasMe.post('/senha', async (req, res) => res.json(await definirSenha(req.usuario, req.body ?? {})));

rotasMe.get('/verificacao', async (req, res) => res.json(await V.minhaVerificacao(req.usuario)));
rotasMe.post('/verificacao', async (req, res) => res.status(201).json(await V.enviarDocumento(req.usuario, req.body ?? {})));
rotasMe.get('/perfil', async (req, res) => res.json(await Perfil.meuPerfil(req.usuario)));
rotasMe.post('/logo', async (req, res) => res.status(201).json(await Perfil.trocarLogo(req.usuario, req.body?.base64)));
rotasMe.delete('/logo', async (req, res) => res.json(await Perfil.tirarLogo(req.usuario)));
rotasMe.post('/fotos', async (req, res) => res.status(201).json(await Perfil.adicionarFoto(req.usuario, req.body?.base64)));
rotasMe.delete('/fotos/:fotoId', async (req, res) => { if (!/^\d{1,18}$/.test(req.params.fotoId)) throw new ErroApp(404, 'Foto não encontrada.', 'nao_encontrado'); res.json(await Perfil.removerFoto(req.usuario, req.params.fotoId)); });
rotasMe.post('/numero/codigo', async (req, res) => res.json(await pedirCodigoDoNumeroNovo(req.usuario, req.body ?? {}, req.ip)));
rotasMe.post('/numero', async (req, res) => res.json(await trocarNumero(req.usuario, req.body ?? {}, req.token)));

rotasMe.get('/dados', async (req, res) => {
  res.set('Content-Disposition', 'attachment; filename="meus-dados-agrovinc.json"');
  res.json(await exportarDados(req.usuario));
});

rotasMe.post('/push', async (req, res) => {
  const token = String(req.body.token ?? '');
  if (!/^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(token)) throw new ErroApp(400, 'Token de notificação inválido.', 'push_token');
  await consulta(`INSERT INTO push_tokens (token, usuario_id, plataforma) VALUES ($1, $2, $3)
                  ON CONFLICT (token) DO UPDATE SET usuario_id = $2, plataforma = $3`, [token, req.usuario.id, req.body.plataforma ?? null]);
  res.json({ ok: true });
});

// Exigência da Apple e do Google: a pessoa precisa conseguir excluir a conta pelo app.
rotasMe.delete('/', async (req, res) => {
  await excluirConta(req.usuario.id);
  res.json({ ok: true });
});
