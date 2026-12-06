import { Router } from 'express';
import { paraOApp } from '../services/aparencia.js';

// Pública (o app precisa dela antes do login): só cores, letra e modelo de tela. Nada de pessoa.
export const rotasAparencia = Router();
rotasAparencia.get('/', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  res.json(await paraOApp());
});
