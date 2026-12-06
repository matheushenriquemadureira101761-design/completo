import { Router } from 'express';
import { loginOpcional } from '../middleware/visitante.js';
import { ErroApp } from '../lib/erros.js';
import * as Perfil from '../services/perfil.js';
import { anunciosAtivosDe } from '../services/anuncios.js';

// Perfil de quem oferece serviço. Visitante também vê (é o que dá confiança antes de criar conta).
export const rotasPerfis = Router();
rotasPerfis.get('/:id', (req, _res, next) => (/^\d{1,18}$/.test(req.params.id) ? next() : next(new ErroApp(404, 'Perfil não encontrado.', 'nao_encontrado'))), loginOpcional,
  async (req, res) => res.json(await Perfil.perfilPublicoDe(req.params.id, (id) => anunciosAtivosDe(req.usuario, id))));
