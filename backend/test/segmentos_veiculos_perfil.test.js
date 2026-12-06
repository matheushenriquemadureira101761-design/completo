// Segmentos, busca inteligente, Meus veículos e perfil/contato — com o banco de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let marta; let joao; let ze;
let bau; let graneleiro; let carretinha;

const ids = (r) => r.dados.itens.map((i) => i.titulo);
const buscar = (q, token = joao.token) => app.api('GET', `/anuncios?${new URLSearchParams(q)}`, null, token);
const veiculo = (extra) => ({ tipo: 'bau', marcaModelo: 'Mercedes-Benz Atego 2426', capacidadeKg: 8000, ...extra });
async function assinar(whatsappDigitos) {
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento)
    SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE whatsapp = $1
    ON CONFLICT (usuario_id) DO UPDATE SET vencimento = CURRENT_DATE + 30`, [whatsappDigitos]);
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, veiculos, orcamentos, contatos, avaliacoes RESTART IDENTITY CASCADE');
  marta = await app.entrar('(66) 99999-3001', 'fornecedor', 'Marta Silva');
  joao = await app.entrar('(66) 99999-3002', 'contratante', 'João Pereira');
  ze = await app.entrar('(66) 99999-3003', 'fornecedor', 'Zé do Campo');
});
after(async () => { app.servidor.close(); await pool.end(); });

// ---------------- Meus veículos ----------------
test('veículos: cadastro único, classificação automática e mensagens claras', async () => {
  const ok = await app.api('POST', '/veiculos', veiculo(), marta.token);
  assert.equal(ok.status, 201, JSON.stringify(ok.dados));
  assert.deepEqual(ok.dados.segmentos, ['cargas_gerais']);
  bau = ok.dados.id;

  const g = await app.api('POST', '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Graneleira', capacidadeKg: 30000 }, marta.token);
  assert.deepEqual(g.dados.segmentos, ['agronegocio']);
  graneleiro = g.dados.id;

  const c = await app.api('POST', '/veiculos', { tipo: 'carretinha', marcaModelo: 'Reboque 2 eixos', capacidadeKg: 800 }, marta.token);
  assert.equal(c.status, 201);
  carretinha = c.dados.id;

  // carretinha pequena não vira grande porte nem carga de grãos
  assert.equal((await app.api('POST', '/veiculos', { tipo: 'carretinha', marcaModelo: 'Reboque', capacidadeKg: 800, cargas: ['graos'] }, marta.token)).dados.codigo, 'cargas');
  assert.equal((await app.api('POST', '/veiculos', { tipo: 'carretinha', marcaModelo: 'Reboque', capacidadeKg: 30000 }, marta.token)).dados.codigo, 'capacidadeKg');

  // dúvida: o servidor pede confirmação em vez de adivinhar
  const duvida = await app.api('POST', '/veiculos', { tipo: 'sider', marcaModelo: 'Randon Sider', capacidadeKg: 25000 }, marta.token);
  assert.equal(duvida.status, 400);
  assert.equal(duvida.dados.precisaConfirmar, true);
  assert.deepEqual(duvida.dados.opcoes, ['cargas_gerais', 'agronegocio']);

  const lista = await app.api('GET', '/veiculos', null, marta.token);
  assert.equal(lista.dados.itens.length, 3);
  assert.equal((await app.api('GET', '/veiculos', null, joao.token)).dados.itens.length, 0, 'cada dono vê só os seus');
});

test('veículos: só o dono mexe; disponibilidade é de cada veículo; pausar e remover', async () => {
  assert.equal((await app.api('PUT', `/veiculos/${bau}`, { marcaModelo: 'Outro' }, joao.token)).status, 403);
  assert.equal((await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'pausado' }, joao.token)).status, 403);

  const hoje = agoraLocal('America/Cuiaba').data;
  const livre = await app.api('PATCH', `/veiculos/${bau}/disponibilidade`, { disponivelEm: somarDias(hoje, 3), indisponiveis: [somarDias(hoje, 5), somarDias(hoje, 5), '2000-01-01'] }, marta.token);
  assert.equal(livre.status, 200, JSON.stringify(livre.dados));
  assert.equal(livre.dados.disponivelEm, somarDias(hoje, 3));
  assert.deepEqual(livre.dados.indisponiveis, [somarDias(hoje, 5)], 'sem repetir e sem datas que já passaram');
  const itens = (await app.api('GET', '/veiculos', null, marta.token)).dados.itens;
  assert.equal(itens.find((v) => v.id === graneleiro).disponivelEm, null, 'o outro veículo não foi afetado');
  assert.equal((await app.api('PATCH', `/veiculos/${bau}/disponibilidade`, { indisponiveis: ['amanhã'] }, marta.token)).status, 400);

  // editar o tipo refaz a classificação
  const mudou = await app.api('PUT', `/veiculos/${carretinha}`, { tipo: 'utilitario', marcaModelo: 'Fiorino', capacidadeKg: 600 }, marta.token);
  assert.equal(mudou.status, 200, JSON.stringify(mudou.dados));
  assert.equal(mudou.dados.tipo, 'utilitario');

  await app.api('PATCH', `/veiculos/${carretinha}/status`, { status: 'removido' }, marta.token);
  assert.equal((await app.api('GET', '/veiculos', null, marta.token)).dados.itens.length, 2);
  // volta a disponibilidade do baú para os testes de busca abaixo
  await app.api('PATCH', `/veiculos/${bau}/disponibilidade`, { disponivelEm: null, indisponiveis: [] }, marta.token);
});

// ---------------- Anúncios com veículo, segmento e busca ----------------
test('anúncio de frete com veículo herda o segmento; máquina é sempre Agronegócio', async () => {
  const frete = (extra) => ({ ...ANUNCIO, categoria: 'fretes', precoCentavos: 900, unidade: 'km', ...extra });
  const a = await app.api('POST', '/anuncios', frete({ titulo: 'Mudanças e entregas com baú', veiculoId: bau }), marta.token);
  assert.equal(a.status, 201, JSON.stringify(a.dados));
  assert.equal((await app.api('GET', `/anuncios/${a.dados.id}`, null, marta.token)).dados.segmento, 'cargas_gerais');
  await app.api('POST', '/anuncios', frete({ titulo: 'Frete de grãos graneleiro', veiculoId: graneleiro }), marta.token);

  // sem veículo: o dono escolhe o segmento (sem escolha, serve aos dois, como os anúncios antigos)
  await app.api('POST', '/anuncios', frete({ titulo: 'Frete geral sem veículo cadastrado', segmento: 'cargas_gerais' }), ze.token);
  const semEscolha = await app.api('POST', '/anuncios', frete({ titulo: 'Frete qualquer sem escolher' }), ze.token);
  assert.equal((await app.api('GET', `/anuncios/${semEscolha.dados.id}`, null, ze.token)).dados.segmento, 'ambos');
  assert.equal((await app.api('POST', '/anuncios', frete({ titulo: 'Frete segmento errado', segmento: 'marte' }), ze.token)).dados.codigo, 'segmento');

  const maq = await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Trator 110 cv com operador' }, ze.token);
  assert.equal((await app.api('GET', `/anuncios/${maq.dados.id}`, null, ze.token)).dados.segmento, 'agronegocio');
  assert.equal((await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Trator no segmento errado', segmento: 'cargas_gerais' }, ze.token)).dados.codigo, 'segmento');

  // veículo de outra pessoa ou em anúncio que não é frete não vale
  assert.equal((await app.api('POST', '/anuncios', frete({ titulo: 'Usando veículo alheio', veiculoId: bau }), ze.token)).status, 403);
  assert.equal((await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Trator com veículo', veiculoId: bau }, marta.token)).dados.codigo, 'veiculo_categoria');
});

test('busca por segmento: Cargas Gerais, Agronegócio e Pesquisar tudo', async () => {
  const gerais = ids(await buscar({ segmento: 'cargas_gerais', raio: '300' }));
  assert.ok(gerais.includes('Mudanças e entregas com baú'));
  assert.ok(gerais.includes('Frete geral sem veículo cadastrado'));
  assert.ok(gerais.includes('Frete qualquer sem escolher'), '"ambos" aparece nos dois');
  assert.equal(gerais.includes('Frete de grãos graneleiro'), false);
  assert.equal(gerais.includes('Trator 110 cv com operador'), false);

  const agro = ids(await buscar({ segmento: 'agronegocio', raio: '300' }));
  assert.ok(agro.includes('Frete de grãos graneleiro'));
  assert.ok(agro.includes('Trator 110 cv com operador'));
  assert.equal(agro.includes('Mudanças e entregas com baú'), false);

  const tudo = ids(await buscar({ raio: '300' }));
  assert.ok(tudo.includes('Mudanças e entregas com baú') && tudo.includes('Frete de grãos graneleiro') && tudo.includes('Trator 110 cv com operador'));
  assert.deepEqual(ids(await buscar({ segmento: 'qualquer-coisa', raio: '300' })).sort(), tudo.sort(), 'segmento desconhecido = Pesquisar tudo');
});

test('busca em linguagem comum: a carga precisa ser aceita pelo veículo', async () => {
  const geladeira = await buscar({ q: 'transportar uma geladeira para Nova Xavantina', raio: '300' });
  assert.equal(geladeira.status, 200, JSON.stringify(geladeira.dados));
  assert.deepEqual(geladeira.dados.interpretado.destino, { nome: 'Nova Xavantina', uf: 'MT' });
  assert.equal(geladeira.dados.interpretado.categoria, 'fretes');
  const g = ids(geladeira);
  assert.ok(g.includes('Mudanças e entregas com baú'), 'baú aceita eletrodoméstico');
  assert.equal(g.includes('Frete de grãos graneleiro'), false, 'graneleiro não leva geladeira, mesmo sendo caminhão');

  const soja = await buscar({ q: 'transportar soja de Água Boa', raio: '300' });
  assert.equal(soja.dados.interpretado.origem.nome, 'Água Boa');
  const s = ids(soja);
  assert.ok(s.includes('Frete de grãos graneleiro'));
  assert.equal(s.includes('Mudanças e entregas com baú'), false, 'baú não leva grãos');
});

test('busca respeita a agenda do veículo: pausado ou ocupado no dia não aparece', async () => {
  const hoje = agoraLocal('America/Cuiaba').data;
  const dia = somarDias(hoje, 6);
  await app.api('PATCH', `/veiculos/${bau}/disponibilidade`, { indisponiveis: [dia] }, marta.token);
  assert.equal(ids(await buscar({ data: dia, raio: '300' })).includes('Mudanças e entregas com baú'), false, 'ocupado nesse dia');
  assert.ok(ids(await buscar({ data: somarDias(dia, 1), raio: '300' })).includes('Mudanças e entregas com baú'), 'livre no dia seguinte');
  assert.ok(ids(await buscar({ raio: '300' })).includes('Mudanças e entregas com baú'), 'sem data pedida, não restringe');

  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'pausado' }, marta.token);
  assert.equal(ids(await buscar({ raio: '300' })).includes('Mudanças e entregas com baú'), false, 'veículo pausado some das buscas');
  await app.api('PATCH', `/veiculos/${bau}/status`, { status: 'ativo' }, marta.token);
  assert.ok(ids(await buscar({ raio: '300' })).includes('Mudanças e entregas com baú'));
});

// ---------------- Perfil e contato ----------------
test('perfil: nome profissional aparece normalmente, sem CPF, e o titular edita CNPJ e telefone', async () => {
  const ant = await app.api('GET', '/anuncios', null, joao.token);
  const idMudanca = ant.dados.itens.find((i) => i.titulo === 'Mudanças e entregas com baú').id;
  assert.equal((await app.api('GET', `/anuncios/${idMudanca}`, null, joao.token)).dados.fornecedor.linha, 'Marta Silva — Nova Xavantina-MT', 'sem ocupação, só nome e cidade');

  const ed = await app.api('PATCH', '/me', { profissao: 'Transportadora', cnpj: '11.222.333/0001-82', telefone: '(66) 99999-3001' }, marta.token);
  assert.equal(ed.status, 400, 'CNPJ inventado é barrado');
  assert.equal(ed.dados.codigo, 'cnpj');
  const ok = await app.api('PATCH', '/me', { profissao: 'Transportadora', cnpj: '', telefone: '(66) 99999-3001' }, marta.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.dados));
  assert.equal(ok.dados.usuario.profissao, 'Transportadora');
  assert.equal(ok.dados.usuario.cnpj, null, 'CNPJ é opcional');
  assert.equal((await app.api('PATCH', '/me', { telefone: '123' }, marta.token)).dados.codigo, 'telefone');
  assert.equal((await app.api('PATCH', '/me', { profissao: 'x'.repeat(41) }, marta.token)).dados.codigo, 'profissao');

  const det = (await app.api('GET', `/anuncios/${idMudanca}`, null, joao.token)).dados.fornecedor;
  assert.equal(det.linha, 'Marta Silva — Transportadora — Nova Xavantina-MT');
  const texto = JSON.stringify(det);
  assert.equal(/cpf|documento|cnpj|telefone|whatsapp":"/i.test(texto.replace('whatsappConfirmado', '')), false, 'dados restritos não saem no perfil público');
  assert.equal(det.nome, 'Marta Silva', 'o nome não é borrado nem para quem está no plano gratuito');
});

test('plano: Gratuito não recebe o WhatsApp (o servidor recusa); o Básico recebe', async () => {
  const idAnuncio = (await app.api('GET', '/anuncios?raio=300', null, joao.token)).dados.itens.find((i) => i.titulo === 'Mudanças e entregas com baú').id;
  const me = (await app.api('GET', '/me', null, joao.token)).dados;
  assert.equal(me.plano, 'gratuito');
  assert.deepEqual(me.limites, { ofertasAtivas: 3, pedidosAtivos: 3 });
  assert.equal((await app.api('GET', `/anuncios/${idAnuncio}`, null, joao.token)).dados.whatsappLiberado, false);
  const r = await app.api('POST', `/anuncios/${idAnuncio}/contato`, null, joao.token);
  assert.equal(r.status, 403);
  assert.equal(r.dados.codigo, 'plano_whatsapp');
  assert.equal(JSON.stringify(r.dados).includes('wa.me'), false);

  await assinar('5566999993002');
  assert.equal((await app.api('GET', '/me', null, joao.token)).dados.plano, 'basico');
  assert.equal((await app.api('GET', `/anuncios/${idAnuncio}`, null, joao.token)).dados.whatsappLiberado, true);
  assert.match((await app.api('POST', `/anuncios/${idAnuncio}/contato`, null, joao.token)).dados.link, /^https:\/\/wa\.me\/5566999993001/);
});
