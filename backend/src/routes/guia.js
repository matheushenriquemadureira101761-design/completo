import { Router } from 'express';
import { loginOpcional } from '../middleware/visitante.js';
import * as G from '../services/guia.js';

// Guia da região: ver a lista não exige conta (só escolher a cidade). Pedir para reivindicar, corrigir ou remover exige conta.
export const rotasGuia = Router();
rotasGuia.get('/', loginOpcional, async (req, res) => {
  res.json(await G.listar({ cidade: req.usuario.cidade, uf: req.usuario.uf, tipo: req.query.tipo, q: String(req.query.q ?? '').slice(0, 80), usuario: req.usuario }));
});
