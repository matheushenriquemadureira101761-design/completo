import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { ErroApp } from '../lib/erros.js';
import * as F from '../services/frota.js';

export const rotasFrota = Router();
rotasFrota.use(exigirLogin);
rotasFrota.param('id', (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, 'Não encontrado.', 'nao_encontrado')));

rotasFrota.get('/', async (req, res) => res.json(await F.estadoDaFrota(req.usuario)));
rotasFrota.get('/relatorio', async (req, res) => res.json(await F.relatorioDaFrota(req.usuario, req.query)));
rotasFrota.post('/convites/:id/aceitar', async (req, res) => res.json(await F.responderConvite(req.usuario, req.params.id, true)));
rotasFrota.post('/convites/:id/recusar', async (req, res) => res.json(await F.responderConvite(req.usuario, req.params.id, false)));
rotasFrota.delete('/membros/:id', async (req, res) => res.json(await F.removerMembro(req.usuario, req.params.id)));

rotasFrota.post('/membros', async (req, res) => res.status(201).json(await F.convidar(req.usuario, req.body ?? {})));
rotasFrota.patch('/veiculos/:id/motorista', async (req, res) => res.json(await F.designarMotoristaDoVeiculo(req.usuario, req.params.id, req.body?.motoristaId)));
rotasFrota.patch('/operacoes/:id/motorista', async (req, res) => res.json(await F.designarMotoristaDaOperacao(req.usuario, req.params.id, req.body?.motoristaId)));
