// Erros com número e relato de problema pela pessoa.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { numeroDoErro, codigosNumerados } = await import('../src/lib/codigosErro.js');
const { codigosUsados } = await import('../scripts/numerar-erros.mjs');
let app; let ana;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };

before(async () => { app = await subirApp(); await consulta('TRUNCATE relatos_erro RESTART IDENTITY'); ana = await app.entrar('(66) 99999-6101', 'contratante', 'Ana Relatora'); });
after(async () => { app.servidor.close(); await pool.end(); });

test('todo tipo de erro do código tem número, e nenhum número se repete', () => {
  const numeros = codigosNumerados();
  const faltando = codigosUsados().filter((c) => !numeros[c]);
  assert.deepEqual(faltando, [], `rode "npm run erros" no backend: faltam ${faltando.join(', ')}`);
  const valores = Object.values(numeros);
  assert.equal(new Set(valores).size, valores.length, 'número repetido');
  assert.ok(numeroDoErro('codigo_que_nao_existe') >= 20000, 'erro novo ainda sem número recebe um provisório de 5 dígitos');
});

test('a resposta de erro do servidor traz o número', async () => {
  const r = await app.api('GET', '/anuncios/999999', null, ana.token);
  assert.ok(r.status >= 400);
  assert.equal(typeof r.dados.numero, 'number', JSON.stringify(r.dados));
  assert.equal(r.dados.numero, numeroDoErro(r.dados.codigo));
  assert.equal((await app.api('GET', '/rota-que-nao-existe')).dados.numero, numeroDoErro('nao_encontrado'));
});

test('a pessoa envia o erro para a equipe e ele aparece no painel; relato vazio é recusado', async () => {
  assert.equal((await app.api('POST', '/suporte/erros', {}, ana.token)).status, 400);
  const ok = await app.api('POST', '/suporte/erros', { numero: 1007, codigo: 'anuncio_inexistente', status: 404, mensagem: 'Anúncio não encontrado.', tela: '/anuncio/5', plataforma: 'ios', versao: '1.0.0', descricao: 'Abri o anúncio e deu erro' }, ana.token);
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.equal((await app.api('POST', '/suporte/erros', { descricao: 'Sem conta, mas deu problema na entrada' })).status, 201, 'quem ainda não tem conta também pode relatar');
  const lista = await app.api('GET', '/admin/relatos', null, undefined, EQUIPE);
  assert.equal(lista.status, 200);
  assert.equal(lista.dados.itens.length, 2);
  const a = lista.dados.itens.find((i) => i.numero === 1007);
  assert.equal(a.pessoa, 'Ana Relatora');
  assert.equal(a.tela, '/anuncio/5');
  assert.equal((await app.api('POST', `/admin/relatos/${a.id}/resolver`, {}, undefined, EQUIPE)).status, 200);
  assert.equal((await app.api('GET', '/admin/relatos', null, undefined, EQUIPE)).dados.itens.length, 1);
});
