// Filtro de contato do chat: função pura. Barra telefone disfarçado, mas deixa passar valores, medidas e quantidades.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analisarContato } from '../src/lib/contato.js';

const bloqueia = (t, motivo) => { const r = analisarContato(t); assert.equal(r.bloqueado, true, `deveria barrar: ${t}`); if (motivo) assert.equal(r.motivo, motivo, t); };
const libera = (t) => assert.equal(analisarContato(t).bloqueado, false, `não deveria barrar: ${t}`);

test('barra telefone em vários formatos e disfarces', () => {
  bloqueia('meu número é 66999991234', 'telefone');
  bloqueia('chama em (66) 99999-1234', 'telefone');
  bloqueia('66 9 9999 1234', 'telefone');
  bloqueia('+55 66 99999-1234', 'telefone');
  bloqueia('6 6 9 9 9 9 9 1 2 3 4', 'telefone');
  bloqueia('seis seis nove nove nove nove nove um dois tres quatro', 'telefone');
  bloqueia('66-99999.1234', 'telefone');
  bloqueia('fixo 66 3438 1234', 'telefone');
});

test('barra e-mail, link, perfil e aplicativos de contato', () => {
  bloqueia('joao@gmail.com', 'email');
  bloqueia('joao arroba gmail ponto com', 'email');
  bloqueia('veja https://exemplo.com.br/loja', 'link');
  bloqueia('wa.me/5566999991234', 'link');
  bloqueia('me segue @joao_agro', 'usuario');
  bloqueia('me chama no whatsapp', 'aplicativo');
  bloqueia('vamos no ZAP?', 'aplicativo');
  bloqueia('manda no telegram', 'aplicativo');
  bloqueia('passa o seu telefone', 'pedido_de_contato');
  bloqueia('vamos conversar fora do app', 'pedido_de_contato');
});

test('não barra valores, quantidades, medidas, datas, placas e conversa normal', () => {
  libera('O frete fica R$ 15.000,00 para 30 toneladas');
  libera('Preciso levar 1.500.000.000 de sementes? brincadeira, são 12 500 kg');
  libera('Carga de 12 500 kg saindo dia 01/12/2026 às 14:30');
  libera('A carreta tem 14,5 metros e 2,60 de largura, placa ABC1D23');
  libera('Preciso de 66 caixas e mais 99 sacas');
  libera('Pode ser dia 10 ou dia 12? Combinado, pago metade na saída');
  libera('Pagamento por pix na entrega fica bom?');
  libera('Esse é o doc do veículo, tudo certo');
  libera('Obrigado! Fico no aguardo da sua resposta.');
  libera('');
});

test('número com cara de telefone mas sem DDD válido não é barrado', () => {
  libera('Código do pedido 2000123456');
  libera('0000000000');
});

test('barra disfarces: emoji, dinheiro picado, letras trocadas e números por extenso misturados', () => {
  for (const t of [
    '6️⃣6️⃣9️⃣9️⃣9️⃣9️⃣9️⃣1️⃣2️⃣3️⃣4️⃣',
    'R$ 66,99 R$ 99,91 R$ 234',
    'sessenta e seis 99999 1234',
    '66 noventa e nove noventa e nove 91234',
    'seis seis n0ve n0ve n0ve n0ve n0ve um d01s tr3s qu4tro',
  ]) assert.equal(analisarContato(t).bloqueado, true, t);
});

test('não barra três preços seguidos nem quantidades de mudança', () => {
  for (const t of ['R$ 1.800 R$ 200 R$ 150', 'São 20 móveis, 2 camas, 1 geladeira e 3 mesas 15 cadeiras', 'Dia 15 às 8h, 120 km, R$ 2.500']) assert.equal(analisarContato(t).bloqueado, false, t);
});

test('telefone mandado em pedaços, em várias mensagens, é barrado na que completa', async () => {
  const { analisarSequencia } = await import('../src/lib/contato.js');
  assert.equal(analisarSequencia([], '66').bloqueado, false);
  assert.equal(analisarSequencia(['66'], '99999').bloqueado, false);
  assert.equal(analisarSequencia(['66', '99999'], '1234').bloqueado, true);
  assert.equal(analisarSequencia(['66', 'ok', '99999'], 'um dois três quatro').bloqueado, true);
  assert.equal(analisarSequencia(['15', '800'], '20').bloqueado, false, 'preços soltos não formam telefone');
  assert.equal(analisarSequencia(['66', '99999'], 'combinado, são 20 móveis').bloqueado, false, 'mensagem com conversa não entra na conta');
});
