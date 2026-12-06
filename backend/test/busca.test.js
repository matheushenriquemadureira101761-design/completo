// Busca inteligente: função pura, não precisa de banco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarBusca, casarTexto, anuncioNoSegmento, segmentoValido, AJUDA_SEGMENTO } from '../src/lib/busca.js';
import { normalizarTexto } from '../src/lib/validacao.js';

test('"transportar uma geladeira para Nova Xavantina" acha carga, destino e segmento', () => {
  const r = interpretarBusca('transportar uma geladeira para Nova Xavantina');
  assert.deepEqual(r.termos, ['geladeira']);
  assert.deepEqual(r.destino, { nome: 'Nova Xavantina', uf: 'MT' });
  assert.equal(r.origem, null);
  assert.equal(r.categoriaSugerida, 'fretes');
  assert.equal(r.segmentoSugerido, 'cargas_gerais');
});

test('"transportar soja de Água Boa" acha origem e sugere Agronegócio', () => {
  const r = interpretarBusca('transportar soja de Água Boa', { ufDaPessoa: 'MT' });
  assert.deepEqual(r.termos, ['soja']);
  assert.deepEqual(r.origem, { nome: 'Água Boa', uf: 'MT' });
  assert.equal(r.destino, null);
  assert.equal(r.segmentoSugerido, 'agronegocio');
});

test('origem e destino na mesma frase, com a sigla do estado', () => {
  const r = interpretarBusca('levar milho de Sorriso MT para Paranaguá PR');
  assert.deepEqual(r.origem, { nome: 'Sorriso', uf: 'MT' });
  assert.deepEqual(r.destino, { nome: 'Paranaguá', uf: 'PR' });
  assert.deepEqual(r.termos, ['milho']);
});

test('cidade com nome repetido usa o estado da pessoa', () => {
  const r = interpretarBusca('frete para Bom Jesus', { ufDaPessoa: 'RS' });
  assert.equal(r.destino.uf, 'RS');
});

test('cidade de nome repetido, sem estado e sem pista, fica marcada como ambígua', () => {
  const r = interpretarBusca('transportar soja de Água Boa');
  assert.equal(r.origem.nome, 'Água Boa');
  assert.equal(r.origem.ambigua, true);
});

test('palavra comum não vira cidade', () => {
  const r = interpretarBusca('trator de pneu para plantio');
  assert.equal(r.origem, null);
  assert.equal(r.destino, null);
  assert.deepEqual(r.termos, ['trator', 'pneu', 'plantio']);
  assert.equal(r.categoriaSugerida, null);
});

test('sinônimos só entre coisas parecidas: soja acha graneleiro, geladeira não', () => {
  const graneleiro = normalizarTexto('Caminhão graneleiro 30 toneladas');
  const bau = normalizarTexto('Caminhão baú para mudanças e eletrodomésticos');
  assert.equal(casarTexto(graneleiro, interpretarBusca('soja').grupos).casa, true);
  assert.equal(casarTexto(graneleiro, interpretarBusca('geladeira').grupos).casa, false);
  assert.equal(casarTexto(bau, interpretarBusca('geladeira').grupos).casa, true);
  assert.equal(casarTexto(bau, interpretarBusca('soja').grupos).casa, false);
});

test('todas as ideias digitadas precisam aparecer', () => {
  const t = normalizarTexto('Trator 110 cv com operador');
  assert.equal(casarTexto(t, interpretarBusca('trator operador').grupos).casa, true);
  assert.equal(casarTexto(t, interpretarBusca('trator drone').grupos).casa, false);
});

test('segmento: "ambos" aparece nos dois; sem segmento, tudo aparece', () => {
  assert.equal(anuncioNoSegmento('ambos', 'cargas_gerais'), true);
  assert.equal(anuncioNoSegmento('agronegocio', 'cargas_gerais'), false);
  assert.equal(anuncioNoSegmento('cargas_gerais', 'cargas_gerais'), true);
  assert.equal(anuncioNoSegmento('agronegocio', null), true);
  assert.equal(segmentoValido('qualquer'), null);
  assert.equal(segmentoValido('agronegocio'), 'agronegocio');
});

test('exemplos do Agronegócio não falam de geladeira, e os de Cargas Gerais não falam de soja', () => {
  assert.doesNotMatch(JSON.stringify(AJUDA_SEGMENTO.agronegocio), /geladeira/i);
  assert.doesNotMatch(JSON.stringify(AJUDA_SEGMENTO.cargas_gerais), /soja/i);
});

test('erro de digitação e jeito de falar do campo: colhedeira acha colheitadeira, tratro acha trator', () => {
  const colheitadeira = normalizarTexto('Colheitadeira John Deere com operador');
  assert.equal(casarTexto(colheitadeira, interpretarBusca('colhedeira').grupos).casa, true, 'jeito de falar');
  assert.equal(casarTexto(colheitadeira, interpretarBusca('colheitadera').grupos).casa, true, 'letra faltando');
  assert.equal(casarTexto(colheitadeira, interpretarBusca('colheitaderia').grupos).casa, true, 'letra trocada');
  assert.equal(casarTexto(normalizarTexto('Trator 110 cv'), interpretarBusca('tratro').grupos).casa, true, 'letras invertidas');
  assert.equal(casarTexto(normalizarTexto('Geladeira e eletrodomésticos'), interpretarBusca('geladera').grupos).casa, true);
});

test('o "quase igual" não inventa resultado: palavras curtas ou diferentes não casam', () => {
  const t = normalizarTexto('Frete com caminhão baú para mudanças');
  assert.equal(casarTexto(t, interpretarBusca('soja').grupos).casa, false);
  assert.equal(casarTexto(t, interpretarBusca('baus').grupos).casa, false, 'palavra de 4 letras tem que ser exata');
  assert.equal(casarTexto(normalizarTexto('Trator'), interpretarBusca('carreta').grupos).casa, false);
  assert.equal(casarTexto(normalizarTexto('Plantadeira 13 linhas'), interpretarBusca('colheitadeira').grupos).casa, false);
});

test('cidade escrita errada ou como se fala ainda e reconhecida (Chavantina, Agoa Boa, Querencia sem "em")', () => {
  const o = (t) => interpretarBusca(t);
  assert.equal(o('colheitadeira em Nova Chavantina').origem?.nome, 'Nova Xavantina');
  assert.deepEqual(o('colheitadeira em Nova Chavantina').termos, ['colheitadeira']);
  assert.equal(o('levar geladeira para Nova Chavantina').destino?.nome, 'Nova Xavantina');
  assert.equal(o('tratro Agua Boa').origem?.nome, 'Água Boa');
  assert.equal(o('colheitadeira Agoa Boa').origem?.nome, 'Água Boa');
  assert.equal(o('pulverizaçao Querencia').origem?.nome, 'Querência');
  assert.equal(o('levar soja de Quirência para Nova Xavantina').origem?.nome, 'Querência');
  assert.equal(o('trator velho').origem, null); // palavra comum não vira cidade
});
