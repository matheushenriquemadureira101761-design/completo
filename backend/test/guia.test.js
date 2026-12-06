// Guia da região: cadastro manual pela equipe, lista no app, pedidos de reivindicar/corrigir/remover. Nada de contato automático.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
let app; let pessoa;
const criar = (c) => app.api('POST', '/admin/guia', c, null, EQUIPE);
const OFICINA = { nome: 'Oficina Teste Agrícola', tipo: 'oficina', servicos: 'Conserto de colheitadeira e trator', cidade: 'Nova Xavantina', uf: 'MT', telefone: '(66) 3438-1234', cnpj: '11.222.333/0001-81', comercial: true, fonte: 'site da própria empresa' };

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE guia_empresas RESTART IDENTITY CASCADE');
  pessoa = await app.entrar('(66) 99999-5101', 'contratante', 'Produtor do Guia');
});
after(async () => { await consulta('TRUNCATE guia_empresas RESTART IDENTITY CASCADE'); app.servidor.close(); await pool.end(); });

test('o guia começa vazio (nada de exemplo) e o visitante precisa escolher a cidade', async () => {
  const v = await app.api('GET', '/guia?cidade=Nova%20Xavantina&uf=MT');
  assert.equal(v.status, 200);
  assert.deepEqual(v.dados.itens, []);
  assert.ok(v.dados.tipos.length >= 6);
  assert.equal((await app.api('GET', '/guia')).status, 400);
});

test('só a equipe cadastra, e só empresa com telefone comercial', async () => {
  assert.equal((await app.api('POST', '/admin/guia', OFICINA)).status, 404, 'sem chave da equipe');
  assert.equal((await app.api('POST', '/guia', OFICINA, pessoa.token)).status, 404, 'o app não cadastra');
  for (const [campo, valor] of [['comercial', false], ['comercial', undefined], ['cnpj', '11.222.333/0001-82'], ['telefone', '12345'], ['tipo', 'padaria'], ['cidade', 'Cidadeinexistente'], ['nome', 'a']]) {
    const r = await criar({ ...OFICINA, [campo]: valor });
    assert.equal(r.status, 400, `${campo}=${valor}: ${JSON.stringify(r.dados)}`);
  }
  const ok = await criar(OFICINA);
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal(ok.dados.telefone, '6634381234');
  assert.equal(ok.dados.cnpj, '11222333000181');
  assert.equal((await criar(OFICINA)).status, 409, 'mesmo nome e cidade');
  assert.equal((await criar({ ...OFICINA, nome: 'Sem CNPJ Mecânica', cnpj: '', telefone: '' })).status, 201, 'CNPJ e telefone são opcionais');
});

test('lista no app: cidade da pessoa primeiro, busca sem acento, filtro por tipo, sem dado interno, telefone só no Básico', async () => {
  await criar({ ...OFICINA, nome: 'Drone Agro Barra', tipo: 'drone', cidade: 'Barra do Garças', cnpj: '', telefone: '(66) 99999-0000', servicos: 'Pulverização com drone' });
  await criar({ ...OFICINA, nome: 'Aviação Agrícola Cuiabá', tipo: 'aviacao', cidade: 'Cuiabá', cnpj: '', telefone: '' });
  const r = (await app.api('GET', '/guia', null, pessoa.token)).dados;
  assert.equal(r.itens[0].cidade, 'Nova Xavantina', 'a cidade da pessoa vem primeiro');
  assert.deepEqual(r.itens.map((e) => e.cidade), ['Nova Xavantina', 'Nova Xavantina', 'Cuiabá', 'Barra do Garças'].sort((a, b) => (a === 'Nova Xavantina' ? -1 : b === 'Nova Xavantina' ? 1 : 0)), 'as da cidade primeiro, o resto do estado depois');
  assert.ok(r.itens.every((e) => e.situacao === 'identificada' && !('fonte' in e) && !('cnpj' in e) && !('nota' in e)));
  // A pessoa do teste está no plano Gratuito: o número nem é enviado. Com Básico (cortesia), aparece.
  assert.equal(r.itens.find((e) => e.nome === 'Drone Agro Barra').telefoneBR, '');
  assert.equal(r.telefoneLiberado, false);
  await consulta("UPDATE usuarios SET basico_ate = CURRENT_DATE + 30 WHERE whatsapp LIKE '%999995101'");
  const comBasico = (await app.api('GET', '/guia', null, pessoa.token)).dados;
  assert.equal(comBasico.telefoneLiberado, true);
  assert.equal(comBasico.itens.find((e) => e.nome === 'Drone Agro Barra').telefoneBR, '(66) 99999-0000');
  assert.equal((await app.api('GET', '/guia?tipo=drone', null, pessoa.token)).dados.itens.length, 1);
  assert.equal((await app.api('GET', '/guia?q=PULVERIZACAO', null, pessoa.token)).dados.itens[0].nome, 'Drone Agro Barra');
  assert.equal((await app.api('GET', '/guia?tipo=padaria', null, pessoa.token)).status, 400);
});

test('equipe esconde, edita e remove; o app acompanha', async () => {
  const eq = (await app.api('GET', '/admin/guia', null, null, EQUIPE)).dados.itens;
  const drone = eq.find((e) => e.nome === 'Drone Agro Barra');
  assert.equal(drone.fonte, 'site da própria empresa', 'a equipe vê a fonte');
  await app.api('POST', `/admin/guia/${drone.id}/visivel`, { visivel: false }, null, EQUIPE);
  assert.equal((await app.api('GET', '/guia?tipo=drone', null, pessoa.token)).dados.itens.length, 0);
  assert.equal((await app.api('GET', '/admin/guia?tipo=drone', null, null, EQUIPE)).dados.itens.length, 1, 'a equipe ainda vê');
  await app.api('POST', `/admin/guia/${drone.id}/visivel`, { visivel: true }, null, EQUIPE);
  const ed = await app.api('POST', `/admin/guia/${drone.id}/editar`, { ...OFICINA, nome: 'Drone Agro Barra Ltda', tipo: 'drone', cidade: 'Barra do Garças', cnpj: '' }, null, EQUIPE);
  assert.equal(ed.status, 200, JSON.stringify(ed.dados));
  assert.equal(ed.dados.nome, 'Drone Agro Barra Ltda');
  assert.equal((await app.api('POST', `/admin/guia/${drone.id}/remover`, null, null, EQUIPE)).status, 200);
  assert.equal((await app.api('GET', '/guia?tipo=drone', null, pessoa.token)).dados.itens.length, 0);
  assert.equal((await app.api('POST', '/admin/guia/999999/remover', null, null, EQUIPE)).status, 404);
});

test('ninguém de fora mexe no cadastro (só a equipe pelo painel); busca aceita erro de digitação; telefone só no Básico em diante', async () => {
  const oficina = (await app.api('GET', '/guia', null, pessoa.token)).dados.itens.find((e) => e.nome === OFICINA.nome);
  assert.equal((await app.api('POST', `/guia/${oficina.id}/pedido`, { tipo: 'remover' }, pessoa.token)).status, 404, 'não existe mais pedido pelo app');
  assert.equal((await app.api('GET', '/guia?q=oficna', null, pessoa.token)).dados.itens.length > 0, true, 'erro de digitação ainda acha');
  assert.equal((await app.api('GET', '/guia?q=xyzabc', null, pessoa.token)).dados.itens.length, 0);
  // Visitante e plano Gratuito não veem o telefone (a pessoa nova está nos 7 dias do Básico, então vê).
  const visitante = (await app.api('GET', '/guia?cidade=Nova%20Xavantina&uf=MT')).dados;
  assert.ok(visitante.itens.every((e) => e.telefone === '' && e.telefoneBR === ''));
  assert.ok(visitante.itens.some((e) => e.temTelefone));
  assert.equal(visitante.telefoneLiberado, false);
});
