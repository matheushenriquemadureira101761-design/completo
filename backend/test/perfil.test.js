// Perfil do cadastro: quem oferece (motorista, empresa) e quem precisa veem e usam só o que é seu. Dá para trocar depois.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
let app; let motorista; let produtor; let os_dois;
const TRECHO = { origemCidade: 'Nova Xavantina', origemUf: 'MT', destinoCidade: 'Querência', destinoUf: 'MT' };
const dia = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

before(async () => {
  app = await subirApp();
  motorista = await app.entrar('(66) 99999-6101', 'x', 'Marta Motorista', { emTeste: true, perfilReal: 'oferece' });
  produtor = await app.entrar('(66) 99999-6102', 'x', 'Carlos Produtor', { emTeste: true, perfilReal: 'precisa' });
  os_dois = await app.entrar('(66) 99999-6103', 'x', 'Zeca Dois Lados', { emTeste: true });
});
after(async () => { app.servidor.close(); await pool.end(); });

test('o cadastro guarda o perfil escolhido', async () => {
  const m = (await app.api('GET', '/me', null, motorista.token)).dados.usuario;
  const p = (await app.api('GET', '/me', null, produtor.token)).dados.usuario;
  const d = (await app.api('GET', '/me', null, os_dois.token)).dados.usuario;
  assert.deepEqual([m.fornecedor, m.contratante], [true, false]);
  assert.deepEqual([p.fornecedor, p.contratante], [false, true]);
  assert.deepEqual([d.fornecedor, d.contratante], [true, true]);
});

test('perfil inválido no cadastro é recusado', async () => {
  const c = await app.api('POST', '/auth/codigo', { whatsapp: '(66) 99999-6199', canal: 'whatsapp' });
  const v = await app.api('POST', '/auth/verificar', { whatsapp: '(66) 99999-6199', codigo: c.dados._codigoTeste });
  const f = await app.api('POST', '/auth/concluir', { passe: v.dados.passe, perfil: 'qualquer', nome: 'Fulano de Tal', cidade: 'Nova Xavantina', uf: 'MT', aceiteTermos: true, idade: 40 });
  assert.equal(f.status, 400);
  assert.equal(f.dados.codigo, 'perfil');
});

test('quem só precisa não cadastra veículo nem publica rota; quem só oferece não cria alerta nem carga', async () => {
  const v1 = await app.api('POST', '/veiculos', { tipo: 'bau', marcaModelo: 'Baú', capacidadeKg: 4000 }, produtor.token);
  assert.equal(v1.status, 403); assert.equal(v1.dados.codigo, 'perfil_oferece');
  assert.equal((await app.api('POST', '/estrada', { veiculoId: 1, ...TRECHO, saida: dia(3) }, produtor.token)).dados.codigo, 'perfil_oferece');
  assert.equal((await app.api('POST', '/estrada/alertas', { cidade: 'Nova Xavantina', uf: 'MT' }, motorista.token)).dados.codigo, 'perfil_precisa');
  assert.equal((await app.api('POST', '/cargas', { carga: 'encomendas', pesoKg: 100, ...TRECHO, dataDesejada: dia(3) }, motorista.token)).dados.codigo, 'perfil_precisa');
  assert.equal((await app.api('POST', '/demandas', { categoria: 'maquinas', titulo: 'Preciso de colheitadeira', dataDesejada: dia(5), cidade: 'Nova Xavantina', uf: 'MT' }, motorista.token)).dados.codigo, 'perfil_precisa');
});

test('cada lado consegue fazer o que é seu', async () => {
  const v = await app.api('POST', '/veiculos', { tipo: 'bau', marcaModelo: 'Mercedes Accelo', capacidadeKg: 4000 }, motorista.token);
  assert.equal(v.status, 201, JSON.stringify(v.dados));
  assert.equal((await app.api('POST', '/estrada', { veiculoId: v.dados.id, ...TRECHO, saida: dia(3) }, motorista.token)).status, 201);
  assert.equal((await app.api('POST', '/estrada/alertas', { cidade: 'Nova Xavantina', uf: 'MT', raioKm: 100 }, produtor.token)).status, 201);
  assert.equal((await app.api('POST', '/cargas', { carga: 'encomendas', pesoKg: 100, ...TRECHO, dataDesejada: dia(3) }, produtor.token)).status, 201);
});

test('dá para trocar o perfil depois, e o novo perfil libera as funções', async () => {
  assert.equal((await app.api('POST', '/me/papel', { perfil: 'nada' }, produtor.token)).status, 400);
  const bloqueado = await app.api('POST', '/me/papel', { perfil: 'ambos' }, produtor.token);
  assert.equal(bloqueado.status, 403);
  assert.equal(bloqueado.dados.codigo, 'perfil_ambos_pro', 'sem o Plano Pró não dá para ter os dois');
  const um = await app.api('POST', '/me/papel', { perfil: 'oferece' }, produtor.token);
  assert.equal(um.status, 200, 'trocar de lado, um só, é livre');
  await consulta("UPDATE usuarios SET pro_ate = CURRENT_DATE + 30 WHERE id = $1", [produtor.id]);
  const r = await app.api('POST', '/me/papel', { perfil: 'ambos' }, produtor.token);
  assert.equal(r.status, 200);
  assert.deepEqual([r.dados.fornecedor, r.dados.contratante], [true, true]);
  const v = await app.api('POST', '/veiculos', { tipo: 'bau', marcaModelo: 'Baú', capacidadeKg: 4000 }, produtor.token);
  assert.equal(v.status, 201);
});

test('zerar banco de teste: apaga uma vez por valor e nunca fora do modo de teste', async () => {
  const { zerarBancoDeTeste } = await import('../src/zerar-teste.js');
  const { consulta } = await import('../src/db.js');
  assert.equal(await zerarBancoDeTeste(), false, 'sem a variável, não faz nada');
  process.env.ZERAR_BANCO = 'teste-um';
  assert.ok((await consulta('SELECT COUNT(*)::int n FROM usuarios')).rows[0].n > 0);
  assert.equal(await zerarBancoDeTeste(), true);
  assert.equal((await consulta('SELECT COUNT(*)::int n FROM usuarios')).rows[0].n, 0);
  assert.equal(await zerarBancoDeTeste(), false, 'o mesmo valor não apaga de novo');
  delete process.env.ZERAR_BANCO;
});

test('cadastro pede idade: só números e só maior de 18 anos; a idade volta no /me', async () => {
  async function tentar(numero, idade) {
    const c = await app.api('POST', '/auth/codigo', { whatsapp: numero, canal: 'whatsapp' });
    const v = await app.api('POST', '/auth/verificar', { whatsapp: numero, codigo: c.dados._codigoTeste });
    return app.api('POST', '/auth/concluir', { passe: v.dados.passe, perfil: 'precisa', idade, nome: 'Fulano de Tal', cidade: 'Nova Xavantina', uf: 'MT', aceiteTermos: true });
  }
  assert.equal((await tentar('(66) 99999-6201', undefined)).dados.codigo, 'idade');
  assert.equal((await tentar('(66) 99999-6202', 'abc')).dados.codigo, 'idade');
  assert.equal((await tentar('(66) 99999-6203', 17)).dados.codigo, 'menor_de_idade');
  const ok = await tentar('(66) 99999-6204', 68);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal((await app.api('GET', '/me', null, ok.dados.token)).dados.usuario.idade, 68);
});

test('no cadastro não existe "os dois": só um lado, e sem escolha o cadastro não anda', async () => {
  async function tentar(numero, perfil) {
    const c = await app.api('POST', '/auth/codigo', { whatsapp: numero, canal: 'whatsapp' });
    const v = await app.api('POST', '/auth/verificar', { whatsapp: numero, codigo: c.dados._codigoTeste });
    return app.api('POST', '/auth/concluir', { passe: v.dados.passe, perfil, idade: 40, nome: 'Fulano de Tal', cidade: 'Nova Xavantina', uf: 'MT', aceiteTermos: true });
  }
  const dois = await tentar('(66) 99999-6301', 'ambos');
  assert.equal(dois.status, 403);
  assert.equal(dois.dados.codigo, 'perfil_ambos_pro');
  assert.equal((await tentar('(66) 99999-6302', undefined)).dados.codigo, 'perfil');
});
