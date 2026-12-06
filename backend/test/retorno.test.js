// Retorno Inteligente: função pura. A carga só "combina" se o veículo aceita, cabe, está livre, na data e na região.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combinaComRota } from '../src/lib/retorno.js';

const veiculo = (extra = {}) => ({ status: 'ativo', cargas: ['graos', 'insumos'], capacidadeKg: 30000, disponivelEm: null, indisponiveis: [], ...extra });
const rota = (extra = {}) => ({ origem: { cidade: 'Água Boa', uf: 'MT' }, destino: { cidade: 'Querência', uf: 'MT' }, saida: '2026-12-10', desvioKm: 80, ...extra });
const carga = (extra = {}) => ({ carga: 'graos', pesoKg: 20000, origem: { cidade: 'Água Boa', uf: 'MT' }, destino: { cidade: 'Querência', uf: 'MT' }, dataDesejada: '2026-12-10', dataFim: null, ...extra });

test('carga igual à rota, no dia, combina com a nota máxima', () => {
  const r = combinaComRota(rota(), carga(), veiculo());
  assert.equal(r.ok, true);
  assert.equal(r.pontos, 100);
});

test('mais perto e na data exata fica na frente de mais longe e com folga de um dia', () => {
  const exata = combinaComRota(rota(), carga(), veiculo());
  const folga = combinaComRota(rota(), carga({ dataDesejada: '2026-12-11' }), veiculo());
  const longe = combinaComRota(rota(), carga({ origem: { cidade: 'Canarana', uf: 'MT' } }), veiculo());
  assert.equal(folga.ok, true);
  assert.ok(exata.pontos > folga.pontos);
  assert.equal(longe.ok, true);
  assert.ok(exata.pontos > longe.pontos);
});

test('não combina: veículo que não aceita a carga, ainda que seja caminhão', () => {
  assert.equal(combinaComRota(rota(), carga({ carga: 'eletrodomesticos' }), veiculo()).motivo, 'carga_incompativel');
  assert.equal(combinaComRota(rota(), carga({ carga: 'animais' }), veiculo()).motivo, 'carga_incompativel');
});

test('não combina: não cabe, veículo pausado ou ocupado no dia', () => {
  assert.equal(combinaComRota(rota(), carga({ pesoKg: 45000 }), veiculo()).motivo, 'capacidade');
  assert.equal(combinaComRota(rota(), carga({ pesoKg: null }), veiculo()).ok, true, 'sem peso informado, não barra');
  assert.equal(combinaComRota(rota(), carga(), veiculo({ status: 'pausado' })).motivo, 'veiculo_indisponivel');
  assert.equal(combinaComRota(rota(), carga(), veiculo({ indisponiveis: ['2026-12-10'] })).motivo, 'veiculo_ocupado');
  assert.equal(combinaComRota(rota(), carga(), veiculo({ disponivelEm: '2026-12-20' })).motivo, 'veiculo_ocupado');
});

test('não combina: data fora do período e rota longe demais', () => {
  assert.equal(combinaComRota(rota(), carga({ dataDesejada: '2026-12-15' }), veiculo()).motivo, 'data');
  assert.equal(combinaComRota(rota(), carga({ dataDesejada: '2026-12-01', dataFim: '2026-12-05' }), veiculo()).motivo, 'data');
  assert.equal(combinaComRota(rota(), carga({ dataDesejada: '2026-12-05', dataFim: '2026-12-12' }), veiculo()).ok, true, 'período que inclui a saída');
  assert.equal(combinaComRota(rota({ desvioKm: 10 }), carga({ origem: { cidade: 'Canarana', uf: 'MT' } }), veiculo()).motivo, 'rota');
  assert.equal(combinaComRota(rota(), carga({ destino: { cidade: 'São Paulo', uf: 'SP' } }), veiculo()).motivo, 'rota');
});
