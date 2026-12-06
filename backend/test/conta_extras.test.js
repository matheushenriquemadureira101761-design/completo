// Fotos de veículo, troca do número de WhatsApp, auditoria do painel, checagem de ambiente e prontidão.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';
import { problemasDeAmbiente } from '../src/lib/ambiente.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let ana; let beto; let veiculo;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const jpeg = () => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]).toString('base64');

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, veiculo_fotos, rotas_estrada, anuncios, auditoria_equipe RESTART IDENTITY CASCADE');
  ana = await app.entrar('(66) 99999-1401', 'fornecedor', 'Ana Fotos');
  beto = await app.entrar('(66) 99999-1402', 'contratante', 'Beto Número');
  veiculo = (await post(ana.token, '/veiculos', { tipo: 'bau', marcaModelo: 'Iveco Fotos', capacidadeKg: 5000 })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('fotos do veículo: só o dono envia, só imagem de verdade, até 6, e aparecem para quem vê o anúncio', async () => {
  const f = await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: jpeg() });
  assert.equal(f.status, 201, JSON.stringify(f.dados));
  assert.match(f.dados.url, /^\/fotos\/v\d+-.+\.jpg$/);
  assert.equal((await post(beto.token, `/veiculos/${veiculo}/fotos`, { base64: jpeg() })).status, 403, 'não é o dono');
  assert.equal((await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: Buffer.from('isto é um texto qualquer, não uma imagem, com bastante conteúdo para passar do tamanho mínimo do arquivo, ok?').toString('base64') })).dados.codigo, 'foto_formato');
  assert.equal((await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: '' })).dados.codigo, 'foto_invalida');
  assert.equal((await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3 * 1024 * 1024 + 10)]).toString('base64') })).dados.codigo, 'foto_grande');
  for (let i = 0; i < 5; i++) assert.equal((await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: jpeg() })).status, 201);
  assert.equal((await post(ana.token, `/veiculos/${veiculo}/fotos`, { base64: jpeg() })).dados.codigo, 'muitas_fotos');

  const meus = (await app.api('GET', '/veiculos', null, ana.token)).dados.itens[0];
  assert.equal(meus.fotos.length, 6);
  const an = await post(ana.token, '/anuncios', { categoria: 'fretes', titulo: 'Frete com fotos do baú', descricao: '', precoCentavos: 900, unidade: 'km', cidade: 'Nova Xavantina', uf: 'MT', raioKm: 100, veiculoId: veiculo, segmento: 'cargas_gerais', caracteristicas: [] });
  assert.equal(an.status, 201, JSON.stringify(an.dados));
  const det = (await app.api('GET', `/anuncios/${an.dados.id}`, null, beto.token)).dados;
  assert.equal(det.veiculo.fotos.length, 6, 'quem contrata vê o veículo');
  await post(ana.token, '/estrada', { veiculoId: veiculo, origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT', saida: somarDias(hoje, 2) });
  assert.match((await app.api('GET', '/estrada', null, beto.token)).dados.itens[0].foto, /^\/fotos\/v\d+-/);

  assert.equal((await app.api('DELETE', `/veiculos/${veiculo}/fotos/${meus.fotos[0].id}`, null, beto.token)).status, 403);
  assert.equal((await app.api('DELETE', `/veiculos/${veiculo}/fotos/${meus.fotos[0].id}`, null, ana.token)).status, 200);
  assert.equal((await app.api('GET', '/veiculos', null, ana.token)).dados.itens[0].fotos.length, 5);
});

test('troca de número: exige o código enviado ao NÚMERO NOVO, não duplica conta e encerra as outras sessões', async () => {
  const outroAparelho = (await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-1402', senha: 'x' })).status; // sem senha cadastrada: só garante que não entra
  assert.equal(outroAparelho, 401);
  // segunda sessão do Beto (outro celular)
  const c = await post(null, '/auth/codigo', { whatsapp: '(66) 99999-1402' });
  const v = await post(null, '/auth/verificar', { whatsapp: '(66) 99999-1402', codigo: c.dados._codigoTeste });
  const f = await post(null, '/auth/concluir', { passe: v.dados.passe, aceiteTermos: true, idade: 40 });
  const sessaoB = f.dados.token;
  assert.equal((await app.api('GET', '/me', null, sessaoB)).status, 200);

  assert.equal((await post(beto.token, '/me/numero/codigo', { whatsapp: '(66) 99999-1402' })).dados.codigo, 'mesmo_numero');
  assert.equal((await post(beto.token, '/me/numero/codigo', { whatsapp: '(66) 99999-1401' })).dados.codigo, 'numero_em_uso', 'número de outra conta');
  assert.equal((await post(beto.token, '/me/numero/codigo', { whatsapp: '123' })).dados.codigo, 'celular_invalido');
  assert.equal((await post(beto.token, '/me/numero', { whatsapp: '(66) 99999-1499', codigo: '000000' })).status, 400, 'sem pedir código antes');

  const pedido = await post(beto.token, '/me/numero/codigo', { whatsapp: '(66) 99999-1499' });
  assert.equal(pedido.status, 200, JSON.stringify(pedido.dados));
  const errado = await post(beto.token, '/me/numero', { whatsapp: '(66) 99999-1499', codigo: pedido.dados._codigoTeste === '111111' ? '222222' : '111111' });
  assert.equal(errado.dados.codigo, 'codigo_errado');
  assert.equal((await consulta(`SELECT whatsapp FROM usuarios WHERE id = $1`, [beto.id])).rows[0].whatsapp, '5566999991402', 'nada mudou ainda');

  const ok = await post(beto.token, '/me/numero', { whatsapp: '(66) 99999-1499', codigo: pedido.dados._codigoTeste });
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal(ok.dados.whatsapp, '5566999991499');
  assert.equal((await consulta(`SELECT whatsapp FROM usuarios WHERE id = $1`, [beto.id])).rows[0].whatsapp, '5566999991499');
  assert.equal((await app.api('GET', '/me', null, beto.token)).status, 200, 'este aparelho continua logado');
  assert.equal((await app.api('GET', '/me', null, sessaoB)).status, 401, 'o outro aparelho foi desconectado');
  assert.ok((await app.api('GET', '/notificacoes', null, beto.token)).dados.itens.some((n) => n.tipo === 'seguranca'), 'aviso de segurança na caixa');

  // o número antigo fica livre; entrar de novo com ele cria outra conta (o aceite do teste grátis é por número)
  assert.equal((await post(ana.token, '/me/numero/codigo', { whatsapp: '(66) 99999-1499' })).dados.codigo, 'numero_em_uso');
});

test('auditoria: toda ação que muda algo no painel fica registrada; consultas e erros não', async () => {
  const antes = (await app.api('GET', '/admin/auditoria', null, null, EQUIPE)).dados.itens.length;
  await app.api('GET', '/admin/resumo', null, null, EQUIPE);
  assert.equal((await app.api('POST', '/admin/veiculos/999999/pausar', null, null, EQUIPE)).status, 404, 'erro não conta');
  assert.equal((await app.api('POST', `/admin/veiculos/${veiculo}/pausar`, null, null, EQUIPE)).status, 200);
  assert.equal((await app.api('POST', `/admin/usuarios/${ana.id}/pro`, { ate: somarDias(hoje, 10) }, null, EQUIPE)).status, 200);
  await new Promise((r) => setTimeout(r, 200));
  const l = (await app.api('GET', '/admin/auditoria', null, null, EQUIPE)).dados.itens;
  assert.equal(l.length - antes, 2);
  assert.equal(l[0].metodo, 'POST');
  assert.equal(l[0].caminho, `/admin/usuarios/${ana.id}/pro`);
  assert.equal(l[0].alvo, String(ana.id));
  assert.equal(l[0].detalhe.ate, somarDias(hoje, 10));
  assert.equal(l[1].caminho, `/admin/veiculos/${veiculo}/pausar`);
  assert.equal((await app.api('GET', '/admin/auditoria')).status, 404, 'sem a chave, não existe');
});

test('checagem de ambiente em produção e rota de prontidão', async () => {
  assert.deepEqual(problemasDeAmbiente({ NODE_ENV: 'development' }), [], 'fora de produção não reclama');
  const ruim = problemasDeAmbiente({ NODE_ENV: 'production', MODO_TESTE: 'true', SEGREDO_SERVIDOR: 'troque-este-segredo-em-producao' }).join('|');
  for (const trecho of ['SEGREDO_SERVIDOR', 'MODO_TESTE', 'DATABASE_URL', 'ADMIN_TOKEN', 'WHATSAPP_TOKEN', 'FOTOS_S3_BUCKET', 'ROTAS_URL']) assert.match(ruim, new RegExp(trecho));
  const bom = { NODE_ENV: 'production', SEGREDO_SERVIDOR: 'uma-frase-bem-longa-e-aleatoria-123456', MODO_TESTE: 'false', DATABASE_URL: 'postgres://x', ADMIN_TOKEN: 'a'.repeat(24), WHATSAPP_TOKEN: 't', FOTOS_S3_BUCKET: 'b', ROTAS_URL: 'https://rotas.meudominio.com' };
  assert.deepEqual(problemasDeAmbiente(bom), []);
  assert.equal(problemasDeAmbiente({ ...bom, ROTAS_URL: 'https://router.project-osrm.org' }).length, 1, 'servidor público de demonstração não vale em produção');
  const p = await app.api('GET', '/pronto');
  assert.equal(p.status, 200);
  assert.equal(p.dados.banco, true);
});
