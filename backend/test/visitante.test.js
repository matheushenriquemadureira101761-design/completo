// Navegar sem conta: o visitante vê anúncios com a cidade que escolheu, e só isso.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let forn; let idAnuncio;
const visita = (caminho) => app.api('GET', caminho);

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, veiculos, orcamentos RESTART IDENTITY CASCADE');
  forn = await app.entrar('(66) 99999-1501', 'fornecedor', 'José Visível');
  const a = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Colheitadeira John Deere com operador' }, forn.token);
  idAnuncio = a.dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('sem conta e sem cidade: pede a cidade; com cidade: vê a lista e o detalhe', async () => {
  const sem = await visita('/anuncios');
  assert.equal(sem.status, 400);
  assert.equal(sem.dados.codigo, 'cidade_visitante');
  assert.equal((await visita('/anuncios?cidade=Lugar%20Nenhum&uf=MT')).dados.codigo, 'cidade_visitante');

  const lista = await visita('/anuncios?cidade=Nova%20Xavantina&uf=MT&raio=300');
  assert.equal(lista.status, 200, JSON.stringify(lista.dados));
  assert.equal(lista.dados.itens[0].titulo, 'Colheitadeira John Deere com operador');
  assert.equal(lista.dados.itens[0].meu, false);

  const det = await visita(`/anuncios/${idAnuncio}?cidade=Nova%20Xavantina&uf=MT`);
  assert.equal(det.status, 200, JSON.stringify(det.dados));
  assert.equal(det.dados.favorito, false);
  assert.equal(det.dados.whatsappLiberado, false);
  assert.equal(det.dados.fornecedor.nome, 'José Visível');
  assert.equal(/whatsapp":"55|cpf|documento/i.test(JSON.stringify(det.dados)), false, 'nenhum dado de contato vaza para visitante');
});

test('o visitante só lê: tudo o que mexe em algo continua exigindo conta', async () => {
  for (const [m, c] of [['POST', `/anuncios/${idAnuncio}/orcamentos`], ['POST', `/anuncios/${idAnuncio}/contato`], ['POST', '/conversas'], ['POST', `/favoritos/${idAnuncio}`], ['GET', '/anuncios/meus'], ['GET', '/orcamentos'], ['GET', '/me'], ['POST', '/anuncios']]) {
    const r = await app.api(m, c, m === 'POST' ? {} : null);
    assert.equal(r.status, 401, `${m} ${c}`);
  }
});

test('sessão vencida não vira visitante por engano; e quem passou do teste continua no Gratuito, vendo os anúncios', async () => {
  assert.equal((await app.api('GET', '/anuncios?cidade=Nova%20Xavantina&uf=MT', null, 'token-que-nao-existe')).status, 401);
  assert.equal((await app.api('GET', '/anuncios?raio=300', null, forn.token)).status, 200);
  await consulta(`UPDATE usuarios SET teste_fim = CURRENT_DATE - 10 WHERE id = $1`, [forn.id]);
  assert.equal((await app.api('GET', '/anuncios', null, forn.token)).status, 200, 'o Gratuito é para sempre: sem teste não bloqueia');
});
