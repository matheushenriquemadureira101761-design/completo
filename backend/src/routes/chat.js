import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { ErroApp } from '../lib/erros.js';
import * as C from '../services/chat.js';

export const rotasChat = Router();
rotasChat.use(exigirLogin);
rotasChat.param('id', (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, 'Conversa não encontrada.', 'conversa_inexistente')));

rotasChat.get('/', async (req, res) => res.json({ itens: await C.listarConversas(req.usuario) }));
rotasChat.get('/nao-lidas', async (req, res) => res.json(await C.totalNaoLidas(req.usuario)));
rotasChat.get('/:id/mensagens', async (req, res) => res.json(await C.mensagensDaConversa(req.usuario, req.params.id, { depois: req.query.depois })));

rotasChat.get('/:id/mensagens/:mid/midia', async (req, res) => { if (!/^\d{1,18}$/.test(req.params.mid)) throw new ErroApp(404, 'Mídia não encontrada.', 'nao_encontrado'); res.set('Cache-Control', 'private, no-store').json(await C.midiaDaMensagem(req.usuario, req.params.id, req.params.mid)); });

// O arquivo em si (foto ou áudio), para o app mostrar/tocar direto. Só os dois participantes, e nunca em cache público.
rotasChat.get('/:id/mensagens/:mid/arquivo', async (req, res) => {
  if (!/^\d{1,18}$/.test(req.params.mid)) throw new ErroApp(404, 'Mídia não encontrada.', 'nao_encontrado');
  const m = await C.midiaDaMensagem(req.usuario, req.params.id, req.params.mid);
  res.set('Content-Type', m.mime).set('Cache-Control', 'private, max-age=86400').send(Buffer.from(m.dados, 'base64'));
});

rotasChat.post('/:id/midia', async (req, res) => res.status(201).json(await C.enviarMidia(req.usuario, req.params.id, req.body ?? {})));
rotasChat.post('/', async (req, res) => res.status(201).json(await C.abrirConversa(req.usuario, req.body ?? {})));
rotasChat.post('/:id/mensagens', async (req, res) => res.status(201).json(await C.enviarMensagem(req.usuario, req.params.id, req.body ?? {})));
