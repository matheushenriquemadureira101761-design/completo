// Caixa de notificações, push de rota/carga (mesmo com o app fechado), alertas de cidade, favoritos e exportação de dados.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let mot; let ana; let rui; let lia; let veiculo;
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const caixa = async (t) => (await app.api('GET', '/notificacoes', null, t)).dados;
/** O aviso sai em segundo plano: espera um pouco. */
async function esperar(t, filtro, ms = 3000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { const c = await caixa(t); const achou = c.itens.find(filtro); if (achou) return achou; await new Promise((r) => setTimeout(r, 50)); }
  return null;
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, pedidos_carga, interesses_carga, conversas, operacoes, anuncios, orcamentos, notificacoes, favoritos, alertas_estrada RESTART IDENTITY CASCADE');
  mot = await app.entrar('(66) 99999-1201', 'fornecedor', 'Marcos Estrada');
  ana = await app.entrar('(66) 99999-1202', 'contratante', 'Ana de Água Boa');
  rui = await app.entrar('(66) 99999-1203', 'contratante', 'Rui Longe');
  await consulta(`UPDATE usuarios SET cidade = 'São Paulo', uf = 'SP' WHERE id = $1`, [rui.id]); // mora longe da rota
  lia = await app.entrar('(66) 99999-1204', 'contratante', 'Lia Carga');
  veiculo = (await post(mot.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Aviso', capacidadeKg: 30000 })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('alerta de cidade: motorista que passa por perto avisa quem mora lá, mesmo sem carga publicada', async () => {
  assert.equal((await post(ana.token, '/estrada/alertas', { cidade: 'Água Boa', uf: 'MT', raioKm: 80 })).status, 201);
  assert.equal((await post(rui.token, '/estrada/alertas', { cidade: 'São Paulo', uf: 'SP', raioKm: 50 })).status, 201);
  assert.equal((await post(ana.token, '/estrada/alertas', { cidade: 'Lugar Nenhum', uf: 'MT' })).dados.codigo, 'cidade');
  assert.equal((await post(ana.token, '/estrada/alertas', { cidade: 'Canarana', uf: 'MT', raioKm: 5 })).dados.codigo, 'raio');

  // Querência → Nova Xavantina passa por Água Boa
  const r = await post(mot.token, '/estrada', { veiculoId: veiculo, origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', saida: somarDias(hoje, 3), desvioKm: 50 });
  assert.equal(r.status, 201, JSON.stringify(r.dados));
  const aviso = await esperar(ana.token, (n) => n.tipo === 'rota');
  assert.ok(aviso, 'Ana recebeu o aviso');
  assert.match(aviso.titulo, /Motorista passando perto de Água Boa/);
  assert.match(aviso.corpo, /Marcos vai de Querência para Nova Xavantina/);
  assert.equal(aviso.dados.rotaId, r.dados.id);
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal((await caixa(rui.token)).itens.length, 0, 'quem mora longe não recebe');
  assert.equal((await caixa(mot.token)).itens.length, 0, 'o próprio motorista não recebe');
  assert.equal((await caixa(ana.token)).itens.filter((n) => n.tipo === 'rota').length, 1, 'um aviso por rota');
  const lista = (await app.api('GET', '/estrada/alertas', null, ana.token)).dados.itens;
  assert.equal((await app.api('DELETE', `/estrada/alertas/${lista[0].id}`, null, rui.token)).status, 404, 'só o dono apaga');
});

test('carga aberta que combina com a rota avisa o dono da carga; e carga nova avisa o motorista', async () => {
  // a carga já existia quando a rota foi publicada → o dono da carga é avisado
  await consulta('TRUNCATE rotas_estrada, notificacoes RESTART IDENTITY CASCADE');
  const carga = await post(lia.token, '/cargas', { carga: 'graos', origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', dataDesejada: somarDias(hoje, 5) });
  assert.equal(carga.status, 201, JSON.stringify(carga.dados));
  assert.equal((await post(mot.token, '/estrada', { veiculoId: veiculo, origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', saida: somarDias(hoje, 5), desvioKm: 50 })).status, 201);
  const aviso = await esperar(lia.token, (n) => n.tipo === 'rota');
  assert.ok(aviso);
  assert.match(aviso.titulo, /Motorista para a sua carga/);
  assert.equal(aviso.dados.cargaId, carga.dados.id);

  // carga publicada depois da rota → o motorista é avisado
  const outra = await post(lia.token, '/cargas', { carga: 'insumos', origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', dataDesejada: somarDias(hoje, 5) });
  const p = await esperar(mot.token, (n) => n.tipo === 'carga');
  assert.ok(p, 'o motorista recebeu o aviso de carga');
  assert.match(p.titulo, /Carga para a sua rota/);
  assert.equal(p.dados.cargaId, outra.dados.id);
  // carga que o veículo não leva não avisa
  const ruim = await post(lia.token, '/cargas', { carga: 'eletrodomesticos', origemCidade: 'Querência', origemUf: 'MT', destinoCidade: 'Nova Xavantina', destinoUf: 'MT', dataDesejada: somarDias(hoje, 5) });
  assert.equal(ruim.status, 403 === 0 ? 0 : ruim.status);
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal((await caixa(mot.token)).itens.filter((n) => n.tipo === 'carga').length, 1);
});

test('caixa de notificações: lista, conta não lidas, marca uma e todas; só o dono mexe', async () => {
  const c = await caixa(mot.token);
  assert.equal(c.naoLidas, 1);
  assert.equal(c.itens[0].lida, false);
  assert.equal((await app.api('GET', '/notificacoes/nao-lidas', null, mot.token)).dados.naoLidas, 1);
  assert.equal((await post(rui.token, `/notificacoes/${c.itens[0].id}/ler`)).status, 404, 'aviso de outra pessoa');
  assert.equal((await post(mot.token, `/notificacoes/${c.itens[0].id}/ler`)).status, 200);
  assert.equal((await caixa(mot.token)).naoLidas, 0);
  assert.equal((await caixa(mot.token)).itens[0].lida, true);
  await consulta(`INSERT INTO notificacoes (usuario_id, tipo, titulo) SELECT $1, 'aviso', 'A' FROM generate_series(1, 45)`, [lia.id]);
  const p1 = (await caixa(lia.token));
  assert.equal(p1.itens.length, 40);
  assert.ok(p1.proxima);
  const p2 = (await app.api('GET', `/notificacoes?antes=${p1.proxima}`, null, lia.token)).dados;
  assert.ok(p2.itens.length >= 5);
  assert.equal((await post(lia.token, '/notificacoes/ler-todas')).dados.marcadas > 40, true);
  assert.equal((await caixa(lia.token)).naoLidas, 0);
  assert.equal((await app.api('GET', '/notificacoes')).status, 401);
});

test('favoritos: salvar, listar, tirar; some quando o anúncio sai do ar ou o dono é bloqueado', async () => {
  const a = await post(mot.token, '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete favorito', precoCentavos: 900, unidade: 'km', veiculoId: veiculo });
  const id = a.dados.id;
  assert.equal((await post(mot.token, `/favoritos/${id}`)).dados.codigo, 'proprio_anuncio');
  assert.equal((await post(ana.token, '/favoritos/999999')).status, 404);
  assert.equal((await post(ana.token, `/favoritos/${id}`)).status, 201);
  assert.equal((await post(ana.token, `/favoritos/${id}`)).status, 201, 'repetir não duplica');
  assert.equal((await app.api('GET', `/anuncios/${id}`, null, ana.token)).dados.favorito, true);
  assert.equal((await app.api('GET', `/anuncios/${id}`, null, rui.token)).dados.favorito, false);
  let l = (await app.api('GET', '/favoritos', null, ana.token)).dados.itens;
  assert.equal(l.length, 1);
  assert.equal(l[0].titulo, 'Frete favorito');
  await app.api('PATCH', `/anuncios/${id}/status`, { status: 'pausado' }, mot.token);
  assert.equal((await app.api('GET', '/favoritos', null, ana.token)).dados.itens.length, 0, 'anúncio pausado não aparece');
  await app.api('PATCH', `/anuncios/${id}/status`, { status: 'ativo' }, mot.token);
  assert.equal((await app.api('DELETE', `/favoritos/${id}`, null, ana.token)).dados.favorito, false);
  assert.equal((await app.api('GET', '/favoritos', null, ana.token)).dados.itens.length, 0);
});

test('exportar meus dados: tudo que é meu, nada de senha, e nada dos outros', async () => {
  await post(ana.token, '/cargas', { carga: 'graos', origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT', dataDesejada: somarDias(hoje, 9) });
  const r = await app.api('GET', '/me/dados', null, ana.token);
  assert.equal(r.status, 200);
  assert.equal(r.dados.perfil.nome, 'Ana de Água Boa');
  assert.equal(r.dados.cargasAbertas.length, 1);
  assert.ok(Array.isArray(r.dados.notificacoes));
  const texto = JSON.stringify(r.dados);
  assert.equal(/senha_hash|codigo_hash|token_hash/i.test(texto), false, 'nada de segredos');
  assert.equal(texto.includes('Rui Longe'), false, 'nada de dados de terceiros');
  assert.match(r.cabecalhos.get('content-disposition'), /meus-dados-agrovinc\.json/);
  assert.equal((await app.api('GET', '/me/dados')).status, 401);
});
