import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarTextos, trocar, trocarFilhos } from '../src/servicos/textos.js';
import { cor, fonte, modelo, aplicarAparencia } from '../src/tema.js';

test('textos trocados pela equipe: só vale para texto igual ao original', () => {
  aplicarTextos({ Planos: 'Assinaturas', Vazio: '' });
  assert.equal(trocar('Planos'), 'Assinaturas');
  assert.equal(trocar('planos'), 'planos');
  assert.equal(trocar('Vazio'), 'Vazio');
  assert.equal(trocar(undefined), undefined);
  assert.equal(trocar('constructor'), 'constructor');
  assert.equal(trocar('__proto__'), '__proto__');
  assert.deepEqual(trocarFilhos(['Planos', 5, 'Outro']), ['Assinaturas', 5, 'Outro']);
  assert.equal(trocarFilhos(7), 7);
  aplicarTextos(null);
  assert.equal(trocar('Planos'), 'Planos');
});

test('aparência: aplica cores, letra e modelo, ignora o inválido e volta ao de fábrica', () => {
  const fabrica = cor.dourado;
  aplicarAparencia({ cores: { dourado: '#123456', fundo: 'azul' }, fonte: 'moderna', grade: 'blocos' });
  assert.equal(cor.dourado, '#123456');
  assert.notEqual(cor.fundo, 'azul');
  assert.equal(fonte.titulo, 'Archivo_600SemiBold');
  assert.equal(modelo.grade, 'blocos');
  aplicarAparencia({ cores: {}, fonte: 'inexistente', grade: 'cubo' });
  assert.equal(cor.dourado, fabrica);
  assert.equal(fonte.titulo, 'Fraunces_600SemiBold');
  assert.equal(modelo.grade, 'cartoes');
});
