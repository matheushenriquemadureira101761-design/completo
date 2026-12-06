import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { loginOpcional } from '../middleware/visitante.js';
import * as G from '../services/guia.js';

// Guia da região: ver a lista não exige conta (só escolher a cidade). Pedir para reivindicar, corrigir ou remover exige conta.
export const rotasGuia = Router();
rotasGuia.get('/', loginOpcional, async (req, res) => {
  res.json(await G.listar({ cidade: req.usuario.cidade, uf: req.usuario.uf, tipo: req.query.tipo, q: String(req.query.q ?? '').slice(0, 80) }));
});
rotasGuia.post('/:id/pedido', (req, _res, next) => (/^\d{1,18}$/.test(req.params.id) ? next() : next('route')), exigirLogin, async (req, res) => res.status(201).json(await G.pedir(req.usuario, req.params.id, req.body ?? {})));
