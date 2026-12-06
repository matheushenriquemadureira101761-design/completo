// Aparência do app escolhida pela equipe no painel: o app lê em /aparencia, sem login.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
let app;
before(async () => { app = await subirApp(); await consulta("DELETE FROM configuracoes WHERE chave = 'aparencia'"); });
after(async () => { await consulta("DELETE FROM configuracoes WHERE chave = 'aparencia'"); app.servidor.close(); await pool.end(); });

test('sem escolha da equipe, o app recebe a paleta de sempre (Floresta)', async () => {
  const r = await app.api('GET', '/aparencia');
  assert.equal(r.status, 200);
  assert.equal(r.dados.paleta, 'floresta');
  assert.equal(r.dados.fonte, 'classica');
  assert.equal(r.dados.grade, 'cartoes');
  assert.equal(r.dados.cores.dourado, '#0F3D2E');
});

test('o painel exige a chave da equipe', async () => {
  assert.equal((await app.api('GET', '/admin/aparencia')).status, 404);
  assert.equal((await app.api('POST', '/admin/aparencia', { paleta: 'terra', fonte: 'limpa', grade: 'lista' })).status, 404);
});

test('equipe escolhe paleta, letra e modelo; o app já recebe sem login', async () => {
  const cat = (await app.api('GET', '/admin/aparencia', null, null, EQUIPE)).dados;
  assert.equal(cat.catalogo.paletas.length, 5);
  assert.equal(cat.catalogo.fontes.length, 4);
  assert.equal(cat.catalogo.grades.length, 3);
  const s = await app.api('POST', '/admin/aparencia', { paleta: 'safra', fonte: 'moderna', grade: 'blocos' }, null, EQUIPE);
  assert.equal(s.status, 200, JSON.stringify(s.dados));
  const r = (await app.api('GET', '/aparencia')).dados;
  assert.equal(r.paleta, 'safra');
  assert.equal(r.fonte, 'moderna');
  assert.equal(r.grade, 'blocos');
  assert.equal(r.cores.dourado, '#12394F');
  assert.ok(r.versao > 0);
});

test('cor trocada uma a uma vale por cima da paleta e só guarda o que mudou', async () => {
  await app.api('POST', '/admin/aparencia', { paleta: 'floresta', fonte: 'classica', grade: 'cartoes', cores: { dourado: '#aa0000', fundo: '#F5F3EC' } }, null, EQUIPE);
  const r = (await app.api('GET', '/aparencia')).dados;
  assert.equal(r.cores.dourado, '#AA0000');
  const guardado = (await consulta("SELECT valor FROM configuracoes WHERE chave = 'aparencia'")).rows[0].valor;
  assert.deepEqual(guardado.cores, { dourado: '#AA0000' });
});

test('valores inválidos são recusados e nada muda', async () => {
  for (const corpo of [
    { paleta: 'nao-existe', fonte: 'classica', grade: 'cartoes' },
    { paleta: 'floresta', fonte: 'comic', grade: 'cartoes' },
    { paleta: 'floresta', fonte: 'classica', grade: 'cubo' },
    { paleta: 'floresta', fonte: 'classica', grade: 'cartoes', cores: { dourado: 'vermelho' } },
    { paleta: 'floresta', fonte: 'classica', grade: 'cartoes', cores: { cor_inventada: '#112233' } },
  ]) assert.equal((await app.api('POST', '/admin/aparencia', corpo, null, EQUIPE)).status, 400, JSON.stringify(corpo));
  assert.equal((await app.api('GET', '/aparencia')).dados.cores.dourado, '#AA0000');
});

test('restaurar volta ao padrão', async () => {
  const r = await app.api('POST', '/admin/aparencia/restaurar', null, null, EQUIPE);
  assert.equal(r.status, 200);
  const a = (await app.api('GET', '/aparencia')).dados;
  assert.equal(a.paleta, 'floresta');
  assert.equal(a.cores.dourado, '#0F3D2E');
});

test('textos: a equipe troca frases, o app recebe junto com a aparência, e vazio volta ao original', async () => {
  await consulta("DELETE FROM configuracoes WHERE chave = 'textos'");
  assert.equal((await app.api('GET', '/admin/textos')).status, 404, 'exige a chave da equipe');
  const base = (await app.api('GET', '/admin/textos', null, null, EQUIPE)).dados;
  assert.ok(base.catalogo.length > 500, 'lista de textos do app carregada');
  assert.ok(base.catalogo.some((t) => t.texto === 'Planos'));
  assert.deepEqual((await app.api('GET', '/aparencia')).dados.textos, {});

  const s = await app.api('POST', '/admin/textos', { trocas: { Planos: '  Assinaturas ', 'Criar alerta': 'Quero ser avisado', Sair: 'Sair', Voltar: '' } }, null, EQUIPE);
  assert.equal(s.status, 200, JSON.stringify(s.dados));
  assert.deepEqual(s.dados.trocas, { Planos: 'Assinaturas', 'Criar alerta': 'Quero ser avisado' }, 'igual ao original e vazio são descartados');
  assert.deepEqual((await app.api('GET', '/aparencia')).dados.textos, { Planos: 'Assinaturas', 'Criar alerta': 'Quero ser avisado' });

  const vazio = await app.api('POST', '/admin/textos', { trocas: {} }, null, EQUIPE);
  assert.equal(vazio.status, 200);
  assert.deepEqual((await app.api('GET', '/aparencia')).dados.textos, {});
});

test('textos: valores inválidos são recusados', async () => {
  for (const corpo of [{}, { trocas: [] }, { trocas: { A: 5 } }, { trocas: { [' ']: 'x' } }, { trocas: { Planos: 'a'.repeat(401) } }, { trocas: { Planos: 'ruim\u0001' } }]) {
    assert.equal((await app.api('POST', '/admin/textos', corpo, null, EQUIPE)).status, 400, JSON.stringify(corpo).slice(0, 60));
  }
});
