// Navegar sem conta: quem tem sessão entra como usuário; quem não tem entra como VISITANTE, com a cidade que escolheu.
// O visitante só LÊ anúncios (lista e detalhe). Conversar, pedir orçamento, salvar e publicar continuam exigindo conta.
import { usuarioDaSessao } from '../services/sessoes.js';
import { cidadeExiste } from '../lib/validacao.js';
import { fusoDaCidade } from '../lib/datas.js';
import { ErroApp } from '../lib/erros.js';

export async function loginOpcional(req, _res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const usuario = token ? await usuarioDaSessao(token) : null;
  if (usuario && !usuario.suspenso_em) { req.usuario = usuario; req.token = token; return next(); }
  if (token) throw new ErroApp(401, 'Sua sessão terminou. Entre de novo.', 'sem_sessao'); // sessão inválida é diferente de não ter sessão
  const { cidade, uf } = req.query;
  if (!cidade || !uf || !cidadeExiste(String(cidade), String(uf))) throw new ErroApp(400, 'Escolha a sua cidade para ver os anúncios perto de você.', 'cidade_visitante');
  req.usuario = { id: 0, visitante: true, nome: 'Visitante', cidade: String(cidade), uf: String(uf), fuso: fusoDaCidade(String(cidade), String(uf)), teste_fim: '1970-01-01', fornecedor: false };
  next();
}
