// Rota por estrada: servidor de rotas falso (compatível com OSRM), cache, queda para linha reta e privacidade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, servidorFalso, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
const { simplificar, limparCacheDeTrajeto } = await import('../src/services/trajeto.js');
let app; let osrm; let mot; let cli; let op;
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);

before(async () => {
  osrm = await servidorFalso((req) => {
    if (!req.url.startsWith('/route/v1/driving/')) return null;
    const m = req.url.match(/driving\/([-\d.]+),([-\d.]+);([-\d.]+),([-\d.]+)/);
    const [lng1, lat1, lng2, lat2] = m.slice(1).map(Number);
    // estrada "torta": passa por um ponto intermediário (para provar que não é linha reta)
    const meio = [(lng1 + lng2) / 2 + 0.2, (lat1 + lat2) / 2 + 0.3];
    return { json: { code: 'Ok', routes: [{ distance: 187000, duration: 7200, geometry: { type: 'LineString', coordinates: [[lng1, lat1], meio, [lng2, lat2]] } }] } };
  });
  process.env.ROTAS_URL = osrm.url;
  app = await subirApp();
  await consulta('TRUNCATE veiculos, anuncios, orcamentos, operacoes, conversas RESTART IDENTITY CASCADE');
  mot = await app.entrar('(66) 99999-1301', 'fornecedor', 'Motorista Mapa');
  cli = await app.entrar('(66) 99999-1302', 'contratante', 'Cliente Mapa');
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp IN ('5566999991301', '5566999991302')`);
  const v = (await post(mot.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Mapa', capacidadeKg: 30000 })).dados.id;
  const an = await post(mot.token, '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete com mapa', precoCentavos: 900, unidade: 'km', veiculoId: v });
  const p = await post(cli.token, `/anuncios/${an.dados.id}/orcamentos`, { carga: 'graos', dataDesejada: somarDias(hoje, 2), origemCidade: 'Água Boa', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' });
  await post(mot.token, `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 400000 });
  op = (await post(cli.token, `/orcamentos/${p.dados.id}/aceitar`)).dados.operacaoId;
  await post(mot.token, `/operacoes/${op}/iniciar`, { compartilharLocalizacao: true });
  await post(mot.token, `/operacoes/${op}/localizacao`, { lat: -13.2, lng: -52.4 });
});
after(async () => { app.servidor.close(); await osrm.fechar(); await pool.end(); });

test('simplificar mantém a primeira e a última ponta e respeita o limite', () => {
  const pts = Array.from({ length: 1000 }, (_, i) => [i, i]);
  const s = simplificar(pts, 150);
  assert.equal(s.length, 150);
  assert.deepEqual(s[0], [0, 0]);
  assert.deepEqual(s.at(-1), [999, 999]);
  assert.equal(simplificar([[1, 1], [2, 2]], 150).length, 2);
});

test('o GPS devolve o trajeto por estrada, o que falta e o tempo, com origem e destino para o mapa', async () => {
  const r = (await app.api('GET', `/operacoes/${op}/localizacao`, null, cli.token)).dados;
  assert.equal(r.ativa, true);
  assert.equal(r.origem.nome, 'Água Boa - MT');
  assert.equal(r.destino.nome, 'Querência - MT');
  assert.equal(r.trajeto.pontos.length, 3, 'caminho com curva, não uma reta');
  assert.equal(r.trajeto.km, 187);
  assert.equal(r.faltamPorEstradaKm, 187);
  assert.equal(r.chegadaEmMinutos, 120);
  assert.equal(typeof r.faltamKm, 'number', 'a linha reta continua disponível');
  assert.ok(osrm.chamadas.length >= 2);
  assert.match(osrm.chamadas[0].url, /driving\/-52\.\d+,-14\.\d+;-52\.\d+,-12\.\d+/, 'lng,lat de origem e destino');
});

test('a mesma rota é reaproveitada (cache) e a posição atual só gera uma chamada nova', async () => {
  const antes = osrm.chamadas.length;
  await app.api('GET', `/operacoes/${op}/localizacao`, null, cli.token);
  await app.api('GET', `/operacoes/${op}/localizacao`, null, cli.token);
  assert.equal(osrm.chamadas.length, antes, 'nenhuma chamada nova com as mesmas posições');
});

test('se o serviço de rotas cair, o GPS continua com a linha reta', async () => {
  limparCacheDeTrajeto();
  const antigo = process.env.ROTAS_URL;
  process.env.ROTAS_URL = 'http://127.0.0.1:9'; // ninguém escuta aqui
  const r = (await app.api('GET', `/operacoes/${op}/localizacao`, null, cli.token)).dados;
  process.env.ROTAS_URL = antigo;
  assert.equal(r.ativa, true);
  assert.equal(r.trajeto, null);
  assert.equal(r.faltamPorEstradaKm, null);
  assert.equal(typeof r.faltamKm, 'number');
  assert.ok(r.origem && r.destino, 'o mapa ainda tem os dois pontos');
});

test('a privacidade não muda: terceiros não veem e o plano Gratuito não acompanha', async () => {
  const outro = await app.entrar('(66) 99999-1303', 'contratante', 'Intruso Mapa');
  assert.equal((await app.api('GET', `/operacoes/${op}/localizacao`, null, outro.token)).status, 404);
  await consulta(`UPDATE assinaturas SET vencimento = CURRENT_DATE - 30 WHERE usuario_id = $1`, [cli.id]);
  const r = await app.api('GET', `/operacoes/${op}/localizacao`, null, cli.token);
  assert.equal(r.status, 403);
  assert.equal(JSON.stringify(r.dados).includes('pontos'), false);
});
