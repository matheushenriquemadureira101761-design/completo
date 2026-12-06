import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerNumero, calcularFrete } from '../src/lib/calculoFrete.js';

const base = { precoCombustivel: '6', consumo: '2', distancia: '376', margem: '20' };

test('lê numero no jeito brasileiro e rejeita lixo', () => {
  assert.equal(lerNumero('5,89'), 5.89);
  assert.equal(lerNumero('1.234,50'), 1234.5);
  assert.equal(lerNumero('1.234'), 1234);
  assert.equal(lerNumero('376'), 376);
  assert.equal(lerNumero('R$ 5,89'), 5.89);
  assert.equal(lerNumero('20%'), 20);
  assert.equal(lerNumero(''), null);
  assert.equal(lerNumero('   '), null);
  assert.ok(Number.isNaN(lerNumero('abc')));
  assert.ok(Number.isNaN(lerNumero('1,2,3')));
  assert.ok(Number.isNaN(lerNumero('1.2.3')));
});

test('376 km sao 376 km: sem dobrar ida e volta', () => {
  const r = calcularFrete(base);
  assert.equal(r.pronto, true);
  assert.equal(r.distanciaKm, 376);
  assert.equal(r.litros, 188); // 376 / 2
  assert.equal(r.custos.combustivel, 1128); // 188 * 6
});

test('soma todos os custos antes do lucro e o lucro estimado e frete menos TUDO', () => {
  const r = calcularFrete({ ...base, manutencao: '100', pneus: '50,50', pedagios: '80', outros: '41,50' });
  assert.equal(r.custoTotal, 1400); // 1128 + 100 + 50,50 + 80 + 41,50
  assert.equal(r.lucro, 280); // 20% de 1400
  assert.equal(r.frete, 1680);
  assert.equal(r.lucroEstimado, 280);
  assert.equal(r.frete - r.custos.combustivel - r.custos.manutencao - r.custos.pneus - r.custos.pedagios - r.custos.outros, r.lucroEstimado);
  assert.notEqual(r.lucroEstimado, r.frete - r.custos.combustivel); // nao e "so combustivel"
});

test('custos extras vazios valem zero; margem zero = frete igual ao custo', () => {
  const r = calcularFrete({ ...base, margem: '0' });
  assert.equal(r.custos.manutencao, 0);
  assert.equal(r.frete, r.custoTotal);
  assert.equal(r.lucroEstimado, 0);
});

test('campos vazios, zero, negativo e texto invalido', () => {
  assert.deepEqual(calcularFrete({}).faltando, ['precoCombustivel', 'consumo', 'distancia', 'margem']);
  assert.equal(calcularFrete({}).pronto, false);
  assert.match(calcularFrete({ ...base, consumo: '0' }).erros.consumo, /maior que zero/);
  assert.match(calcularFrete({ ...base, distancia: '0' }).erros.distancia, /maior que zero/);
  assert.ok(calcularFrete({ ...base, distancia: '-5' }).erros.distancia);
  assert.ok(calcularFrete({ ...base, margem: '-1' }).erros.margem);
  assert.ok(calcularFrete({ ...base, precoCombustivel: 'abc' }).erros.precoCombustivel);
  assert.ok(calcularFrete({ ...base, pedagios: '-10' }).erros.pedagios);
  assert.ok(calcularFrete({ ...base, pneus: 'x' }).erros.pneus);
  assert.ok(calcularFrete({ ...base, distancia: '999999999' }).erros.distancia);
  assert.equal(calcularFrete({ ...base, margem: '' }).pronto, false);
});

test('arredonda em centavos sem sobrar nem faltar', () => {
  const r = calcularFrete({ precoCombustivel: '5,89', consumo: '2,8', distancia: '123', margem: '12,5', pedagios: '33,33' });
  const soma = r.custos.combustivel + r.custos.manutencao + r.custos.pneus + r.custos.pedagios + r.custos.outros;
  assert.ok(Math.abs(soma - r.custoTotal) < 0.005);
  assert.ok(Math.abs(r.frete - (r.custoTotal + r.lucro)) < 0.005);
  assert.ok(Math.abs(r.lucroEstimado - r.lucro) < 0.005);
});
