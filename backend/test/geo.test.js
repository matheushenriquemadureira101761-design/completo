import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distanciaAoTrecho } from '../src/lib/geo.js';
import { coordenadas } from '../src/lib/distancia.js';

test('Água Boa fica perto do trecho Querência → Nova Xavantina; São Paulo não', () => {
  const que = coordenadas('Querência', 'MT'); const nx = coordenadas('Nova Xavantina', 'MT'); const ab = coordenadas('Água Boa', 'MT'); const sp = coordenadas('São Paulo', 'SP');
  assert.ok(distanciaAoTrecho(ab, que, nx) < 80, 'Água Boa está no caminho');
  assert.ok(distanciaAoTrecho(sp, que, nx) > 500);
  assert.equal(Math.round(distanciaAoTrecho(que, que, nx)), 0, 'o começo do trecho está a 0 km');
  assert.equal(Math.round(distanciaAoTrecho(nx, que, nx)), 0, 'o fim do trecho está a 0 km');
});

test('além das pontas, vale a distância até a ponta mais próxima (não a reta infinita)', () => {
  const a = [-14.0, -52.0]; const b = [-14.0, -51.0];
  const alemDeB = [-14.0, -50.0]; // ~108 km depois de B, em cima da mesma reta
  const d = distanciaAoTrecho(alemDeB, a, b);
  assert.ok(d > 100 && d < 115, `deu ${d}`);
});
