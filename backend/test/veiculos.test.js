// Regras de veículos: função pura, não precisa de banco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validarVeiculo, segmentoDoAnuncio, disponivelNaData, aceitaCargas, CARGAS, TIPOS_VEICULO } from '../src/lib/veiculos.js';
import { interpretarBusca } from '../src/lib/busca.js';

test('baú vai para Cargas Gerais; graneleiro e prancha para o Agronegócio, sem perguntar', () => {
  const bau = validarVeiculo({ tipo: 'bau', marcaModelo: 'Mercedes-Benz Atego', capacidadeKg: 8000 });
  assert.deepEqual(bau.dados.segmentos, ['cargas_gerais']);
  const gran = validarVeiculo({ tipo: 'graneleiro', marcaModelo: 'Randon', capacidadeKg: 30000 });
  assert.deepEqual(gran.dados.segmentos, ['agronegocio']);
  const pran = validarVeiculo({ tipo: 'prancha', marcaModelo: 'Facchini', capacidadeKg: 25000 });
  assert.deepEqual(pran.dados.segmentos, ['agronegocio']);
});

test('carretinha pequena nunca vira transporte de grãos ou de grande porte', () => {
  const ok = validarVeiculo({ tipo: 'carretinha', marcaModelo: 'Reboque 2 eixos', capacidadeKg: 800 });
  assert.deepEqual(ok.dados.segmentos, ['cargas_gerais']);
  assert.equal(ok.dados.cargas.includes('graos'), false);
  const grao = validarVeiculo({ tipo: 'carretinha', marcaModelo: 'Reboque', capacidadeKg: 800, cargas: ['graos'] });
  assert.equal(grao.campo, 'cargas');
  const grande = validarVeiculo({ tipo: 'carretinha', marcaModelo: 'Reboque', capacidadeKg: 20000 });
  assert.equal(grande.campo, 'capacidadeKg');
  const graneleiroPequeno = validarVeiculo({ tipo: 'graneleiro', marcaModelo: 'Qualquer', capacidadeKg: 800 });
  assert.equal(graneleiroPequeno.campo, 'capacidadeKg');
});

test('na dúvida, pede confirmação em vez de adivinhar', () => {
  const duvida = validarVeiculo({ tipo: 'sider', marcaModelo: 'Randon', capacidadeKg: 25000 });
  assert.equal(duvida.precisaConfirmar, true);
  assert.deepEqual(duvida.opcoes, ['cargas_gerais', 'agronegocio']);
  const so = validarVeiculo({ tipo: 'sider', marcaModelo: 'Randon', capacidadeKg: 25000, segmentosEscolhidos: ['agronegocio'] });
  assert.deepEqual(so.dados.segmentos, ['agronegocio']);
  const dois = validarVeiculo({ tipo: 'sider', marcaModelo: 'Randon', capacidadeKg: 25000, segmentosEscolhidos: ['cargas_gerais', 'agronegocio'] });
  assert.equal(segmentoDoAnuncio(dois.dados.segmentos), 'ambos');
  assert.equal(validarVeiculo({ tipo: 'sider', marcaModelo: 'Randon', capacidadeKg: 25000, segmentosEscolhidos: ['outro'] }).campo, 'segmentosEscolhidos');
});

test('segmento só vale se alguma carga aceita pertence a ele', () => {
  const r = validarVeiculo({ tipo: 'carroceria', marcaModelo: 'Volvo', capacidadeKg: 12000, segmentosEscolhidos: ['agronegocio'], cargas: ['moveis'] });
  assert.equal(r.campo, 'cargas');
});

test('campos irrelevantes ao tipo são ignorados', () => {
  const r = validarVeiculo({ tipo: 'tanque', marcaModelo: 'Scania', capacidadeKg: 15000, alturaM: 3, larguraM: 2.5 });
  assert.equal(r.dados.alturaM, null);
  assert.equal(r.dados.larguraM, null);
});

test('faltando dado essencial, devolve a mensagem em português', () => {
  assert.equal(validarVeiculo({}).campo, 'tipo');
  assert.equal(validarVeiculo({ tipo: 'bau', marcaModelo: 'X' }).campo, 'marcaModelo');
  assert.equal(validarVeiculo({ tipo: 'bau', marcaModelo: 'Atego' }).campo, 'capacidadeKg');
  assert.equal(validarVeiculo({ tipo: 'bau', marcaModelo: 'Atego', capacidadeKg: 5000, comprimentoM: 99 }).campo, 'comprimentoM');
  assert.equal(validarVeiculo({ tipo: 'bau', marcaModelo: 'Atego', capacidadeKg: 5000, cargas: [] }).campo, 'cargas');
});

test('cada veículo tem a própria disponibilidade', () => {
  const a = { status: 'ativo', disponivelEm: null, indisponiveis: ['2026-12-10'] };
  const b = { status: 'ativo', disponivelEm: '2026-12-15', indisponiveis: [] };
  assert.equal(disponivelNaData(a, '2026-12-09'), true);
  assert.equal(disponivelNaData(a, '2026-12-10'), false);
  assert.equal(disponivelNaData(b, '2026-12-10'), false);
  assert.equal(disponivelNaData(b, '2026-12-15'), true);
  assert.equal(disponivelNaData({ ...a, status: 'pausado' }, '2026-12-09'), false);
});

test('a carga citada na busca precisa ser aceita pelo veículo', () => {
  const bau = validarVeiculo({ tipo: 'bau', marcaModelo: 'Atego', capacidadeKg: 8000 }).dados;
  const gran = validarVeiculo({ tipo: 'graneleiro', marcaModelo: 'Randon', capacidadeKg: 30000 }).dados;
  const geladeira = interpretarBusca('transportar uma geladeira para Nova Xavantina').cargas;
  const soja = interpretarBusca('transportar soja de Água Boa').cargas;
  assert.deepEqual(geladeira, ['eletrodomesticos']);
  assert.deepEqual(soja, ['graos']);
  assert.equal(aceitaCargas(bau, geladeira), true);
  assert.equal(aceitaCargas(gran, geladeira), false);
  assert.equal(aceitaCargas(gran, soja), true);
  assert.equal(aceitaCargas(bau, soja), false);
  assert.equal(aceitaCargas(bau, []), true); // sem carga citada, não restringe
});

test('toda carga usada nos tipos existe no catálogo, e o app tem a mesma cópia das regras', () => {
  for (const t of Object.values(TIPOS_VEICULO)) for (const c of t.cargas) assert.ok(CARGAS[c], `carga ${c} sem cadastro`);
  assert.equal(fs.readFileSync('src/lib/veiculos.js', 'utf8'), fs.readFileSync('../app/src/lib/veiculos.js', 'utf8'));
});

test('moto leva carga com carretinha; caminhão e conjuntos aceitam eixos da lista', () => {
  const moto = validarVeiculo({ tipo: 'moto', marcaModelo: 'Honda CG 160', capacidadeKg: 200 });
  assert.deepEqual(moto.dados.segmentos, ['cargas_gerais']);
  assert.equal(validarVeiculo({ tipo: 'moto', marcaModelo: 'Honda CG 160', capacidadeKg: 900 }).campo, 'capacidadeKg');
  const bitrem = validarVeiculo({ tipo: 'bitrem', marcaModelo: 'Randon', capacidadeKg: 50000, eixos: 7 });
  assert.equal(bitrem.dados.eixos, 7);
  assert.equal(validarVeiculo({ tipo: 'bitrem', marcaModelo: 'Randon', capacidadeKg: 50000, eixos: 3 }).campo, 'eixos');
  assert.equal(validarVeiculo({ tipo: 'moto', marcaModelo: 'Honda CG 160', capacidadeKg: 200, eixos: 3 }).dados.eixos, null);
});
