import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { ErroApp } from '../lib/erros.js';
import * as N from '../services/notificacoes.js';
import * as C from '../services/conta.js';
import { listarFavoritos } from '../services/anuncios.js';

const soNumero = (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, 'Não encontrado.', 'nao_encontrado'));

// ---------------- Caixa de notificações ----------------
export const rotasNotificacoes = Router();
rotasNotificacoes.use(exigirLogin);
rotasNotificacoes.param('id', soNumero);
rotasNotificacoes.get('/', async (req, res) => res.json(await N.listarNotificacoes(req.usuario, req.query)));
rotasNotificacoes.get('/nao-lidas', async (req, res) => res.json(await N.totalNaoLidas(req.usuario)));
rotasNotificacoes.post('/ler-todas', async (req, res) => res.json(await N.marcarTodasLidas(req.usuario)));
rotasNotificacoes.post('/:id/ler', async (req, res) => res.json(await N.marcarLida(req.usuario, req.params.id)));

// ---------------- Favoritos ----------------
export const rotasFavoritos = Router();
rotasFavoritos.use(exigirLogin);
rotasFavoritos.get('/', async (req, res) => res.json({ itens: await listarFavoritos(req.usuario) }));
rotasFavoritos.param('id', soNumero);
rotasFavoritos.post('/:id', async (req, res) => res.status(201).json(await C.favoritar(req.usuario, req.params.id)));
rotasFavoritos.delete('/:id', async (req, res) => res.json(await C.desfavoritar(req.usuario, req.params.id)));
