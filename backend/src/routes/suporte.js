import { Router } from 'express';
import { usuarioDaSessao } from '../services/sessoes.js';
import * as R from '../services/relatos.js';

// Relato de problema: vale também para quem ainda não tem conta (o erro pode ter acontecido na entrada).
export const rotasSuporte = Router();
rotasSuporte.post('/erros', async (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const usuario = token ? await usuarioDaSessao(token).catch(() => null) : null;
  res.status(201).json(await R.registrar({ usuario, ip: req.ip }, req.body ?? {}));
});
