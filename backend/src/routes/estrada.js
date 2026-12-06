import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { ErroApp } from '../lib/erros.js';
import * as E from '../services/estrada.js';
import * as C from '../services/cargas.js';

const soNumero = (nome) => (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, `${nome} não encontrada.`, 'nao_encontrado'));

// ---------------- Na Estrada ----------------
export const rotasEstrada = Router();
rotasEstrada.use(exigirLogin);
rotasEstrada.param('id', soNumero('Rota'));
rotasEstrada.get('/', async (req, res) => res.json(await E.listarRotasPublicas(req.usuario, req.query)));
rotasEstrada.get('/avisos', async (req, res) => res.json(await E.avisoAutomatico(req.usuario)));
rotasEstrada.post('/avisos', async (req, res) => res.json(await E.definirAvisoAutomatico(req.usuario, req.body ?? {})));
rotasEstrada.get('/alertas', async (req, res) => res.json({ itens: await E.meusAlertas(req.usuario) }));
rotasEstrada.post('/alertas', async (req, res) => res.status(201).json(await E.criarAlerta(req.usuario, req.body ?? {})));
rotasEstrada.delete('/alertas/:id', async (req, res) => res.json(await E.apagarAlerta(req.usuario, req.params.id)));
rotasEstrada.get('/minhas', async (req, res) => res.json({ itens: await E.minhasRotas(req.usuario) }));
rotasEstrada.get('/:id/retorno', async (req, res) => res.json(await E.retornoDaRota(req.usuario, req.params.id)));
rotasEstrada.post('/:id/cancelar', async (req, res) => res.json(await E.cancelarRota(req.usuario, req.params.id)));
rotasEstrada.post('/', async (req, res) => res.status(201).json(await E.publicarRota(req.usuario, req.body ?? {})));

// ---------------- Cargas abertas e ofertas dos motoristas ----------------
export const rotasCargas = Router();
rotasCargas.use(exigirLogin);
rotasCargas.param('id', soNumero('Carga'));
rotasCargas.get('/minhas', async (req, res) => res.json({ itens: await C.minhasCargas(req.usuario) }));
rotasCargas.get('/ofertas', async (req, res) => res.json({ itens: await C.meusInteresses(req.usuario) })); // as que eu mandei como motorista
rotasCargas.get('/:id/rotas', async (req, res) => res.json(await C.rotasParaCarga(req.usuario, req.params.id)));
rotasCargas.get('/:id/interesses', async (req, res) => res.json({ itens: await C.interessesDaCarga(req.usuario, req.params.id) }));
rotasCargas.post('/:id/cancelar', async (req, res) => res.json(await C.cancelarCarga(req.usuario, req.params.id)));
rotasCargas.post('/', async (req, res) => res.status(201).json(await C.publicarCarga(req.usuario, req.body ?? {})));
rotasCargas.post('/:id/convite', async (req, res) => res.json(await C.convidarMotorista(req.usuario, req.params.id, req.body ?? {})));
rotasCargas.post('/:id/interesse', async (req, res) => res.status(201).json(await C.registrarInteresse(req.usuario, req.params.id, req.body ?? {})));

export const rotasInteresses = Router();
rotasInteresses.use(exigirLogin);
rotasInteresses.param('id', soNumero('Oferta'));
rotasInteresses.post('/:id/aceitar', async (req, res) => res.json(await C.aceitarInteresse(req.usuario, req.params.id, req.body?.valorCentavos)));
rotasInteresses.post('/:id/recusar', async (req, res) => res.json(await C.recusarInteresse(req.usuario, req.params.id)));

// ---------------- "Preciso de..." (pedido aberto de máquina, implemento ou serviço) ----------------
import * as D from '../services/demandas.js';
export const rotasDemandas = Router();
rotasDemandas.use(exigirLogin);
rotasDemandas.param('id', soNumero('Pedido'));
rotasDemandas.get('/', async (req, res) => res.json(await D.oportunidades(req.usuario, req.query)));
rotasDemandas.get('/minhas', async (req, res) => res.json({ itens: await D.minhasDemandas(req.usuario) }));
rotasDemandas.get('/respostas', async (req, res) => res.json({ itens: await D.minhasRespostas(req.usuario) }));
rotasDemandas.get('/:id/propostas', async (req, res) => res.json({ itens: await D.propostasDaDemanda(req.usuario, req.params.id) }));
rotasDemandas.post('/:id/cancelar', async (req, res) => res.json(await D.cancelarDemanda(req.usuario, req.params.id)));
rotasDemandas.post('/', async (req, res) => res.status(201).json(await D.publicarDemanda(req.usuario, req.body ?? {})));
rotasDemandas.post('/:id/proposta', async (req, res) => res.status(201).json(await D.responderDemanda(req.usuario, req.params.id, req.body ?? {})));

export const rotasPropostasDemanda = Router();
rotasPropostasDemanda.use(exigirLogin);
rotasPropostasDemanda.param('id', soNumero('Resposta'));
rotasPropostasDemanda.post('/:id/aceitar', async (req, res) => res.json(await D.aceitarProposta(req.usuario, req.params.id, req.body?.valorCentavos)));
rotasPropostasDemanda.post('/:id/recusar', async (req, res) => res.json(await D.recusarProposta(req.usuario, req.params.id)));
