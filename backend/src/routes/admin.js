import { Router } from 'express';
import crypto from 'node:crypto';
import { ErroApp } from '../lib/erros.js';
import * as M from '../services/moderacao.js';
import * as P from '../services/admin.js';
import * as Chat from '../services/chat.js';
import { consulta } from '../db.js';

// Rotas da equipe (usadas pelo painel em /painel). Protegidas pelo cabeçalho X-Admin-Token = ADMIN_TOKEN do .env.
// Sem ADMIN_TOKEN configurado, as rotas ficam desligadas.
function exigirEquipe(req, _res, next) {
  const certo = process.env.ADMIN_TOKEN || '';
  const veio = String(req.headers['x-admin-token'] ?? '');
  const ok = certo.length >= 20 && veio.length === certo.length && crypto.timingSafeEqual(Buffer.from(veio), Buffer.from(certo));
  if (!ok) throw new ErroApp(404, 'Endereço não encontrado.', 'nao_encontrado');
  next();
}

export const rotasAdmin = Router();
rotasAdmin.use(exigirEquipe);
// Auditoria: toda ação que MUDA algo (POST/PATCH/DELETE) e dá certo é registrada com rota, alvo e IP. O corpo guarda só campos curtos e seguros.
rotasAdmin.use((req, res, next) => {
  if (req.method === 'GET') return next();
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    const detalhe = {};
    for (const k of ['decisao', 'acao', 'situacao', 'ate', 'estado']) if (req.body?.[k] !== undefined) detalhe[k] = String(req.body[k]).slice(0, 60);
    consulta('INSERT INTO auditoria_equipe (metodo, caminho, alvo, detalhe, ip) VALUES ($1, $2, $3, $4, $5)',
      [req.method, req.originalUrl.split('?')[0].slice(0, 200), req.path.match(/\d+/)?.[0] ?? null, JSON.stringify(detalhe), req.ip]).catch((e) => console.warn('[Auditoria] não gravou:', e.message));
  });
  next();
});
const soNumero = (_req, _res, next, valor) => next(/^\d{1,18}$/.test(String(valor)) ? undefined : new ErroApp(404, 'Não encontrado.', 'nao_encontrado'));
rotasAdmin.param('id', soNumero);
rotasAdmin.param('anuncioId', soNumero);
import * as V from '../services/verificacao.js';
import * as Ap from '../services/aparencia.js';
import * as Tx from '../services/textos.js';
import * as Rg from '../services/regras.js';
import * as Gu from '../services/guia.js';
import * as Rl from '../services/relatos.js';
rotasAdmin.get('/verificacoes', async (_req, res) => res.json({ itens: await V.pendentes() }));
rotasAdmin.get('/verificacoes/:id/documento', async (req, res) => { const d = await V.documento(req.params.id); res.set('Content-Type', d.mime).set('Cache-Control', 'no-store').send(d.documento); });
rotasAdmin.post('/verificacoes/:id/decidir', async (req, res) => res.json(await V.decidir(req.params.id, req.body ?? {})));
// Aparência do app (cores, letras, modelo das telas). Salvar é POST para ficar na auditoria.
rotasAdmin.get('/aparencia', async (_req, res) => res.json(await Ap.paraOPainel()));
rotasAdmin.post('/aparencia', async (req, res) => res.json(await Ap.salvar(req.body ?? {})));
rotasAdmin.post('/aparencia/restaurar', async (_req, res) => res.json(await Ap.restaurar()));
// Textos do app trocados pela equipe (o painel manda a lista inteira de trocas).
// Guia da região: a equipe cadastra à mão empresas reais (informação comercial pública). O app só mostra; ninguém é contatado.
rotasAdmin.get('/relatos', async (req, res) => res.json(await Rl.listar(req.query.situacao)));
rotasAdmin.post('/relatos/:id/resolver', async (req, res) => res.json(await Rl.resolver(req.params.id)));
rotasAdmin.get('/guia', async (req, res) => res.json(await Gu.listarEquipe(req.query)));
rotasAdmin.post('/guia', async (req, res) => res.status(201).json(await Gu.criar(req.body ?? {})));
rotasAdmin.get('/guia/pedidos', async (req, res) => res.json(await Gu.pedidosAbertos(req.query.status)));
rotasAdmin.post('/guia/pedidos/:id/resolver', async (req, res) => res.json(await Gu.resolverPedido(req.params.id)));
rotasAdmin.post('/guia/:id/editar', async (req, res) => res.json(await Gu.editar(req.params.id, req.body ?? {})));
rotasAdmin.post('/guia/:id/visivel', async (req, res) => res.json(await Gu.mostrarOuEsconder(req.params.id, req.body?.visivel)));
rotasAdmin.post('/guia/:id/remover', async (req, res) => res.json(await Gu.removerDoGuia(req.params.id)));
rotasAdmin.get('/regras', async (_req, res) => res.json(await Rg.paraOPainel()));
rotasAdmin.post('/regras', async (req, res) => res.json(await Rg.salvar(req.body ?? {})));
rotasAdmin.post('/regras/restaurar', async (_req, res) => res.json(await Rg.restaurar()));
rotasAdmin.get('/textos', async (_req, res) => res.json(await Tx.paraOPainel()));
rotasAdmin.post('/textos', async (req, res) => res.json(await Tx.salvar(req.body ?? {})));
rotasAdmin.get('/resumo', async (_req, res) => res.json(await P.resumo()));
rotasAdmin.get('/denuncias', async (req, res) => res.json(await M.denunciasDaEquipe(req.query.status || 'aberta')));
rotasAdmin.post('/denuncias/:anuncioId/resolver', async (req, res) => res.json(await M.resolverDenuncias(req.params.anuncioId, req.body)));
rotasAdmin.get('/denuncias-pessoas', async (req, res) => res.json({ itens: await M.denunciasDePessoasDaEquipe(req.query.status || 'aberta') }));
rotasAdmin.post('/denuncias-pessoas/:id/resolver', async (req, res) => res.json(await M.resolverDenunciaDePessoa(req.params.id, req.body ?? {})));
rotasAdmin.get('/usuarios', async (req, res) => res.json(await P.listarUsuarios(req.query)));
rotasAdmin.get('/usuarios/:id', async (req, res) => res.json(await P.detalheUsuario(req.params.id)));
rotasAdmin.post('/usuarios/:id/suspender', async (req, res) => res.json(await M.suspenderUsuario(req.params.id)));
rotasAdmin.post('/usuarios/:id/reativar', async (req, res) => res.json(await M.reativarUsuario(req.params.id)));
rotasAdmin.post('/usuarios/:id/basico', async (req, res) => res.json(await P.definirBasicoEquipe(req.params.id, req.body?.ate ?? null)));
rotasAdmin.post('/usuarios/:id/pro', async (req, res) => res.json(await P.definirProEquipe(req.params.id, req.body?.ate ?? null)));
rotasAdmin.get('/anuncios', async (req, res) => res.json(await P.listarAnunciosEquipe(req.query)));
rotasAdmin.post('/anuncios/:id/remover', async (req, res) => res.json(await P.removerAnuncioEquipe(req.params.id)));
rotasAdmin.get('/pedidos', async (req, res) => res.json(await P.listarPedidosEquipe(req.query)));
// Mensagens do chat barradas pelo filtro de contato: a equipe confere e marca os falsos positivos.
rotasAdmin.get('/chat/bloqueadas', async (req, res) => res.json({ itens: await Chat.bloqueadasParaRevisao(req.query.situacao || 'pendente') }));
rotasAdmin.post('/chat/bloqueadas/:id/revisar', async (req, res) => res.json(await Chat.revisarBloqueada(req.params.id, req.body?.situacao)));
rotasAdmin.get('/veiculos', async (req, res) => res.json(await P.listarVeiculosEquipe(req.query)));
rotasAdmin.post('/veiculos/:id/pausar', async (req, res) => res.json(await P.pausarVeiculoEquipe(req.params.id)));
rotasAdmin.get('/negocios', async (req, res) => res.json(await P.listarNegociosEquipe(req.query)));
rotasAdmin.get('/rotas', async (req, res) => res.json(await P.listarRotasEquipe(req.query)));
rotasAdmin.post('/rotas/:id/cancelar', async (req, res) => res.json(await P.cancelarRotaEquipe(req.params.id)));
rotasAdmin.get('/cargas', async (req, res) => res.json(await P.listarCargasEquipe(req.query)));
rotasAdmin.post('/cargas/:id/cancelar', async (req, res) => res.json(await P.cancelarCargaEquipe(req.params.id)));
rotasAdmin.get('/auditoria', async (req, res) => {
  const { rows } = await consulta('SELECT id, metodo, caminho, alvo, detalhe, ip, criado_em FROM auditoria_equipe ORDER BY id DESC LIMIT 200');
  res.json({ itens: rows.map((r) => ({ id: Number(r.id), metodo: r.metodo, caminho: r.caminho, alvo: r.alvo, detalhe: r.detalhe, ip: r.ip, em: r.criado_em })) });
});
rotasAdmin.get('/pagamentos', async (req, res) => res.json(await P.listarPagamentosEquipe(req.query)));
