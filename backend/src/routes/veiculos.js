import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import * as V from '../services/veiculos.js';

export const rotasVeiculos = Router();
rotasVeiculos.use(exigirLogin);

rotasVeiculos.get('/', async (req, res) => res.json({ itens: await V.meusVeiculos(req.usuario) }));
rotasVeiculos.patch('/:id/status', async (req, res) => res.json(await V.mudarStatusVeiculo(req.usuario, req.params.id, req.body.status)));
rotasVeiculos.patch('/:id/disponibilidade', async (req, res) => res.json(await V.mudarDisponibilidade(req.usuario, req.params.id, req.body ?? {})));

rotasVeiculos.delete('/:id/fotos/:fotoId', async (req, res) => res.json(await V.removerFotoVeiculo(req.usuario, req.params.id, req.params.fotoId)));

rotasVeiculos.post('/:id/fotos', async (req, res) => res.status(201).json(await V.adicionarFotoVeiculo(req.usuario, req.params.id, req.body ?? {})));
rotasVeiculos.post('/', async (req, res) => res.status(201).json(await V.criarVeiculo(req.usuario, req.body ?? {})));
rotasVeiculos.put('/:id', async (req, res) => res.json(await V.editarVeiculo(req.usuario, req.params.id, req.body ?? {})));
