import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rotasAuth } from './routes/auth.js';
import { rotasMe } from './routes/me.js';
import { rotasAssinatura } from './routes/assinatura.js';
import { rotasPagamentos } from './routes/pagamentos.js';
import { rotasWebhooks } from './routes/webhooks.js';
import { tratarErros } from './middleware/erros.js';
import { buscarCidades } from './lib/validacao.js';
import { rotasAnuncios, rotasOrcamentos, rotasOperacoes, rotasUsuarios } from './routes/anuncios.js';
import { rotasAdmin } from './routes/admin.js';
import { rotasPerfis } from './routes/perfis.js';
import { rotasVeiculos } from './routes/veiculos.js';
import { rotasChat } from './routes/chat.js';
import { pool } from './db.js';
import { rotasNotificacoes, rotasFavoritos } from './routes/conta.js';
import { rotasFrota } from './routes/frota.js';
import { rotasPaginas } from './routes/paginas.js';
import { rotasAparencia } from './routes/aparencia.js';
import { rotasGuia } from './routes/guia.js';
import { rotasSuporte } from './routes/suporte.js';
import { numeroDoErro } from './lib/codigosErro.js';
import { rotasEstrada, rotasCargas, rotasInteresses, rotasDemandas, rotasPropostasDemanda } from './routes/estrada.js';
import { PASTA_FOTOS, CATEGORIAS, UNIDADES } from './services/anuncios.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA_PUBLICA = path.join(RAIZ, 'public');
const PASTA_PAINEL = path.join(RAIZ, '..', 'painel', 'dist');
const PASTA_WEB = path.join(RAIZ, '..', 'app', 'dist'); // versão web do app (só existe dentro da imagem do servidor)

export function criarApp() {
  const app = express();
  // Toda resposta de erro leva o NÚMERO do erro (a pessoa manda esse número para a equipe).
  app.use((_req, res, next) => {
    const json = res.json.bind(res);
    res.json = (corpo) => json(res.statusCode >= 400 && corpo && typeof corpo === 'object' && corpo.codigo && corpo.numero === undefined ? { ...corpo, numero: numeroDoErro(corpo.codigo) } : corpo);
    next();
  });
  app.set('trust proxy', 1);
  // O mapa do Guia roda num quadro dentro da versão web e carrega o Leaflet (unpkg) e as imagens do OpenStreetMap; o quadro herda esta política.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'script-src': ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
        'style-src': ["'self'", 'https:', "'unsafe-inline'"],
        'img-src': ["'self'", 'data:', 'blob:', 'https://*.openstreetmap.org', 'https://unpkg.com', 'https:'],
      },
    },
  }));
  app.use(cors());
  // Guarda o corpo original: a Meta assina os webhooks sobre ele.
  const guardarBruto = (req, _res, buf) => { req.corpoBruto = buf; };
  const jsonPequeno = express.json({ limit: '1mb', verify: guardarBruto });
  const jsonFotos = express.json({ limit: '5mb', verify: guardarBruto }); // só a rota de envio de foto aceita corpo maior
  app.use((req, res, next) => (req.method === 'POST' && (/^\/(anuncios|veiculos)\/\d+\/fotos$/.test(req.path) || /^\/conversas\/\d+\/midia$/.test(req.path) || ['/me/logo', '/me/fotos'].includes(req.path) || req.path === '/me/verificacao') ? jsonFotos : jsonPequeno)(req, res, next));
  // Fotos dos anúncios podem ser exibidas por outros endereços (app, site, pré-visualização). O resto da API segue protegido.
  app.use('/fotos', (_req, res, next) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); next(); }, express.static(PASTA_FOTOS, { maxAge: '30d', fallthrough: false }));

  // Página de pagamento (script e estilo próprios) e painel da equipe (se tiver sido gerado com "npm run build" na pasta painel).
  app.use('/site', express.static(PASTA_PUBLICA, { maxAge: '1h', index: false }));
  if (fs.existsSync(PASTA_PAINEL)) {
    app.use('/painel', express.static(PASTA_PAINEL, { maxAge: '1h' }));
    app.get(/^\/painel(\/.*)?$/, (_req, res) => res.sendFile(path.join(PASTA_PAINEL, 'index.html')));
  }

  if (fs.existsSync(PASTA_WEB)) {
    app.use('/app', express.static(PASTA_WEB, { maxAge: '5m' }));
    app.get(/^\/app(\/.*)?$/, (_req, res) => res.sendFile(path.join(PASTA_WEB, 'index.html')));
  }

  // Páginas públicas exigidas pelas lojas: /termos, /privacidade, /suporte e /excluir-conta.
  app.use(rotasPaginas);
  app.get('/saude', (_req, res) => res.json({ ok: true }));
  app.get('/pronto', async (_req, res) => { try { await pool.query('SELECT 1'); res.json({ ok: true, banco: true }); } catch { res.status(503).json({ ok: false, banco: false }); } });
  app.get('/cidades', (req, res) => res.json(buscarCidades(String(req.query.q ?? ''), 8)));
  app.use('/auth', rotasAuth);
  app.use('/me', rotasMe);
  app.use('/assinatura', rotasAssinatura);
  app.get('/categorias', (_req, res) => res.json({ categorias: CATEGORIAS, unidades: UNIDADES }));
  app.use('/anuncios', rotasAnuncios);
  app.use('/perfis', rotasPerfis);
  app.use('/veiculos', rotasVeiculos);
  app.use('/conversas', rotasChat);
  app.use('/notificacoes', rotasNotificacoes);
  app.use('/favoritos', rotasFavoritos);
  app.use('/frota', rotasFrota);
  app.use('/estrada', rotasEstrada);
  app.use('/cargas', rotasCargas);
  app.use('/interesses', rotasInteresses);
  app.use('/demandas', rotasDemandas);
  app.use('/propostas-demanda', rotasPropostasDemanda);
  app.use('/orcamentos', rotasOrcamentos);
  app.use('/operacoes', rotasOperacoes);
  app.use('/usuarios', rotasUsuarios);
  app.use('/aparencia', rotasAparencia);
  app.use('/guia', rotasGuia);
  app.use('/suporte', rotasSuporte);
  app.use('/admin', rotasAdmin);
  app.use('/webhooks', rotasWebhooks);
  app.use('/', rotasPagamentos);
  app.use((_req, res) => res.status(404).json({ erro: 'Endereço não encontrado.', codigo: 'nao_encontrado' }));
  app.use(tratarErros);
  return app;
}
