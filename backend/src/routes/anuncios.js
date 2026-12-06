import { Router } from 'express';
import { exigirLogin } from '../middleware/autenticacao.js';
import { ErroApp } from '../lib/erros.js';
import { loginOpcional } from '../middleware/visitante.js';
import * as A from '../services/anuncios.js';
import * as M from '../services/moderacao.js';
import * as O from '../services/operacoes.js';
import * as Frota from '../services/frota.js';

export const rotasAnuncios = Router();
// Ver anúncios não exige conta (só escolher a cidade). O resto exige.
// O plano Gratuito é para sempre: não existe mais bloqueio de acesso. O que cada plano pode é decidido em lib/planos.js.
rotasAnuncios.get('/', loginOpcional, async (req, res) => res.json(await A.listarAnuncios(req.usuario, req.query)));
rotasAnuncios.get('/:id', (req, _res, next) => (/^\d+$/.test(req.params.id) ? next() : next('route')), loginOpcional, async (req, res) => res.json(await A.obterAnuncio(req.usuario, req.params.id)));
rotasAnuncios.use(exigirLogin);

rotasAnuncios.get('/meus', async (req, res) => res.json(await A.meusAnuncios(req.usuario)));
rotasAnuncios.patch('/:id/status', async (req, res) => res.json(await A.mudarStatusAnuncio(req.usuario, req.params.id, req.body.status)));
rotasAnuncios.delete('/:id/fotos/:fotoId', async (req, res) => res.json(await A.removerFoto(req.usuario, req.params.id, req.params.fotoId)));

rotasAnuncios.post('/', async (req, res) => res.status(201).json(await A.criarAnuncio(req.usuario, req.body)));
rotasAnuncios.put('/:id', async (req, res) => res.json(await A.editarAnuncio(req.usuario, req.params.id, req.body)));
rotasAnuncios.post('/:id/fotos', async (req, res) => res.status(201).json(await A.adicionarFoto(req.usuario, req.params.id, req.body)));
rotasAnuncios.post('/:id/orcamentos', async (req, res) => res.status(201).json(await A.pedirOrcamento(req.usuario, req.params.id, req.body)));
rotasAnuncios.post('/:id/contato', async (req, res) => res.json(await A.contatoWhatsApp(req.usuario, req.params.id)));
rotasAnuncios.post('/:id/denuncias', async (req, res) => res.status(201).json(await M.denunciar(req.usuario, req.params.id, req.body)));

export const rotasOrcamentos = Router();
rotasOrcamentos.use(exigirLogin);
rotasOrcamentos.get('/', async (req, res) => res.json(await A.listarOrcamentos(req.usuario, req.query.papel === 'recebidos' ? 'recebidos' : 'enviados')));
rotasOrcamentos.patch('/:id', async (req, res) => res.json(await A.mudarStatusOrcamento(req.usuario, req.params.id, req.body.status)));
rotasOrcamentos.post('/:id/proposta', async (req, res) => res.status(201).json(await O.fazerProposta(req.usuario, req.params.id, req.body ?? {})));
rotasOrcamentos.post('/:id/aceitar', async (req, res) => res.json(await O.aceitarProposta(req.usuario, req.params.id, req.body?.valorCentavos)));
rotasOrcamentos.post('/:id/avaliacao', async (req, res) => res.status(201).json(await A.avaliar(req.usuario, req.params.id, req.body)));

export const rotasOperacoes = Router();
rotasOperacoes.use(exigirLogin);
rotasOperacoes.get('/', async (req, res) => res.json({ itens: await O.listarOperacoes(req.usuario) }));
rotasOperacoes.param('id', (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, 'Negócio não encontrado.', 'operacao_inexistente')));
rotasOperacoes.post('/:id/iniciar', async (req, res) => res.json(await O.iniciarOperacao(req.usuario, req.params.id, req.body ?? {})));
rotasOperacoes.post('/:id/entregar', async (req, res) => res.json(await O.entregarOperacao(req.usuario, req.params.id)));
rotasOperacoes.post('/:id/confirmar', async (req, res) => res.json(await O.confirmarOperacao(req.usuario, req.params.id)));
rotasOperacoes.post('/:id/cancelar', async (req, res) => res.json(await O.cancelarOperacao(req.usuario, req.params.id)));
rotasOperacoes.post('/:id/localizacao', async (req, res) => res.json(await O.enviarLocalizacao(req.usuario, req.params.id, req.body ?? {})));
rotasOperacoes.get('/:id/localizacao', async (req, res) => res.json(await O.verLocalizacao(req.usuario, req.params.id)));
rotasOperacoes.patch('/:id/motorista', async (req, res) => res.json(await Frota.designarMotoristaDaOperacao(req.usuario, req.params.id, req.body?.motoristaId)));
rotasOperacoes.post('/:id/avaliacao', async (req, res) => res.status(201).json(await O.avaliarOperacao(req.usuario, req.params.id, req.body ?? {})));

export const rotasUsuarios = Router();
rotasUsuarios.use(exigirLogin);
rotasUsuarios.param('id', (_req, _res, next, v) => next(/^\d{1,18}$/.test(String(v)) ? undefined : new ErroApp(404, 'Usuário não encontrado.', 'usuario_inexistente')));
rotasUsuarios.get('/bloqueados', async (req, res) => res.json(await M.listarBloqueados(req.usuario)));
rotasUsuarios.post('/:id/bloqueio', async (req, res) => res.json(await M.bloquear(req.usuario, req.params.id)));
rotasUsuarios.delete('/:id/bloqueio', async (req, res) => res.json(await M.desbloquear(req.usuario, req.params.id)));
// Denunciar a pessoa do outro lado de uma conversa (regra 1.2 da Apple): a equipe analisa em até 24 horas.
rotasUsuarios.post('/:id/denuncias', async (req, res) => res.status(201).json(await M.denunciarPessoa(req.usuario, req.params.id, req.body ?? {})));
