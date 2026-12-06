// Revisão geral: senha (criar/trocar e bloqueio por tentativas), contato escondido em textos livres,
// valor que mudou na hora de aceitar, e fotos apagadas junto com a conta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { PASTA_FOTOS } = await import('../src/services/armazenamento.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let ana; let beto; let carla;
const hoje = agoraLocal('America/Cuiaba').data;
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 5)]).toString('base64');

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE anuncios, orcamentos, operacoes, conversas, perfil_fotos, interesses_carga, pedidos_carga, demandas RESTART IDENTITY CASCADE');
  ana = await app.entrar('(66) 99999-2101', 'fornecedor', 'Ana Anunciante');
  beto = await app.entrar('(66) 99999-2102', 'contratante', 'Beto Cliente');
  carla = await app.entrar('(66) 99999-2103', 'contratante', 'Carla Conta');
});
after(async () => { app.servidor.close(); await pool.end(); });

test('senha: criar/trocar logado, entrar com ela e bloqueio depois de 5 erros', async () => {
  assert.equal((await app.api('POST', '/me/senha', { senha: '123' }, ana.token)).dados.codigo, 'senha', 'curta demais');
  assert.equal((await app.api('POST', '/me/senha', { senha: 'x'.repeat(101) }, ana.token)).status, 400, 'longa demais');
  assert.equal((await app.api('POST', '/me/senha', { senha: 'abcdef' })).status, 401, 'precisa estar logado');
  const ok = await app.api('POST', '/me/senha', { senha: 'senha-nova-1' }, ana.token);
  assert.equal(ok.status, 200);
  assert.equal((await app.api('GET', '/me', null, ana.token)).dados.usuario.temSenha, true);
  assert.equal((await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'senha-nova-1' })).status, 200);

  // 4 erros: ainda dá a resposta comum; o 5º já bloqueia
  for (let i = 0; i < 4; i++) {
    const r = await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'errada' });
    assert.equal(r.status, 401); assert.equal(r.dados.codigo, 'senha_errada');
  }
  const quinto = await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'errada' });
  assert.equal(quinto.status, 429); assert.equal(quinto.dados.codigo, 'senha_bloqueada');
  // bloqueada: nem a senha certa entra
  assert.equal((await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'senha-nova-1' })).status, 429);
  // passados os 15 minutos, volta a valer (e o contador zera ao acertar)
  await consulta(`UPDATE usuarios SET senha_bloqueada_ate = NOW() - INTERVAL '1 minute' WHERE whatsapp = '5566999992101'`);
  assert.equal((await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'senha-nova-1' })).status, 200);
  assert.equal((await consulta(`SELECT senha_erros FROM usuarios WHERE whatsapp = '5566999992101'`)).rows[0].senha_erros, 0);
  // trocar a senha também zera o bloqueio
  await consulta(`UPDATE usuarios SET senha_erros = 3, senha_bloqueada_ate = NOW() + INTERVAL '10 minutes' WHERE whatsapp = '5566999992101'`);
  assert.equal((await app.api('POST', '/me/senha', { senha: 'outra-senha-2' }, ana.token)).status, 200);
  assert.equal((await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'outra-senha-2' })).status, 200);
  assert.equal((await app.api('POST', '/auth/senha', { whatsapp: '(66) 99999-2101', senha: 'senha-nova-1' })).status, 401, 'a antiga deixou de valer');
});

test('anúncio e perfil: telefone, e-mail, link e rede social no texto são barrados; preço e medidas passam', async () => {
  const base = { ...ANUNCIO, titulo: 'Trator 4x4 2012 com 85 cv' };
  const legitimo = await app.api('POST', '/anuncios', { ...base, descricao: 'Atende 2.500 hectares por safra, placa ABC1D23, saída às 06:30. Valor combinado por hectare.', caracteristicas: ['Com operador', '4x4'] }, ana.token);
  assert.equal(legitimo.status, 201, JSON.stringify(legitimo.dados));
  for (const [campo, texto, motivo] of [
    ['descricao', 'Ligue para (66) 99999-8888 e fale comigo', 'telefone'],
    ['descricao', 'Meu zap é sessenta e seis nove nove nove nove nove oito oito oito oito', 'telefone'],
    ['titulo', 'Frete barato fale no whatsapp', 'aplicativo'],
    ['descricao', 'escreva para joao@gmail.com', 'email'],
    ['descricao', 'veja em www.meusite.com.br', 'link'],
    ['descricao', 'me segue @fretesbaratos', 'usuario'],
  ]) {
    const r = await app.api('POST', '/anuncios', { ...base, [campo]: texto }, ana.token);
    assert.equal(r.status, 400, `${campo}: ${texto}`);
    assert.equal(r.dados.codigo, 'contato_no_texto', `${campo}: ${texto}`);
    assert.equal(r.dados.motivo, motivo, `${campo}: ${texto}`);
  }
  const caract = await app.api('POST', '/anuncios', { ...base, caracteristicas: ['Fale no zap 66999998888'] }, ana.token);
  assert.equal(caract.dados.codigo, 'contato_no_texto');
  // editar também confere
  const id = legitimo.dados.id;
  assert.equal((await app.api('PUT', `/anuncios/${id}`, { ...base, descricao: 'chame (66) 99999-8888' }, ana.token)).dados.codigo, 'contato_no_texto');

  // perfil
  assert.equal((await app.api('PATCH', '/me', { sobre: 'Liga no 66 99999 8888' }, ana.token)).dados.codigo, 'contato_no_texto');
  assert.equal((await app.api('PATCH', '/me', { nomeEmpresa: 'Fretes (66) 99999-8888' }, ana.token)).dados.codigo, 'contato_no_texto');
  assert.equal((await app.api('PATCH', '/me', { profissao: 'zap 66999998888' }, ana.token)).dados.codigo, 'contato_no_texto');
  assert.equal((await app.api('PATCH', '/me', { sobre: 'Frota própria de 6 caminhões, 20 anos de estrada, desde 2004.' }, ana.token)).status, 200);
});

test('pedido de orçamento e proposta: sem Plano Básico dos dois lados, contato escondido na mensagem é barrado', async () => {
  const anuncio = (await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Pulverizador autopropelido' }, ana.token)).dados.id;
  const dia = somarDias(hoje, 5);
  const ruim = await app.api('POST', `/anuncios/${anuncio}/orcamentos`, { mensagem: 'me chama no 66 99999 8888', dataDesejada: dia }, beto.token);
  assert.equal(ruim.status, 400); assert.equal(ruim.dados.codigo, 'contato_no_texto');
  const palavrao = await app.api('POST', `/anuncios/${anuncio}/orcamentos`, { mensagem: 'seu otario', dataDesejada: dia }, beto.token);
  assert.equal(palavrao.dados.codigo, 'palavra_proibida', 'a mensagem do pedido também passa pelo filtro de palavrões');
  const pedido = await app.api('POST', `/anuncios/${anuncio}/orcamentos`, { mensagem: 'Preciso para 300 hectares, dia 10.', dataDesejada: dia }, beto.token);
  assert.equal(pedido.status, 201, JSON.stringify(pedido.dados));

  const proposta = (v, m) => app.api('POST', `/orcamentos/${pedido.dados.id}/proposta`, { valorCentavos: v, mensagem: m }, ana.token);
  assert.equal((await proposta(100000, 'pode ligar 66999998888')).dados.codigo, 'contato_no_texto');
  assert.equal((await proposta(100000, 'Faço por esse valor, com o combustível incluso.')).status, 201);

  // os dois com Plano Básico: a regra do chat vale (contato é livre)
  await consulta(`INSERT INTO assinaturas (usuario_id, origem, metodo, dia_cobranca, vencimento) SELECT id, 'site', 'pix', 1, CURRENT_DATE + 30 FROM usuarios WHERE id = ANY($1) ON CONFLICT DO NOTHING`, [[ana.id, beto.id]]);
  assert.equal((await proposta(100000, 'pode ligar 66999998888')).status, 201);
});

test('aceitar com o valor que mudou na hora: o app manda o valor que viu e o servidor confere', async () => {
  const anuncio = (await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Plantadeira 24 linhas' }, ana.token)).dados.id;
  const pedido = (await app.api('POST', `/anuncios/${anuncio}/orcamentos`, { mensagem: 'Para 100 hectares', dataDesejada: somarDias(hoje, 8) }, carla.token)).dados.id;
  await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 100000 }, ana.token);
  // o fornecedor muda o preço enquanto o cliente olhava a tela
  await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 900000 }, ana.token);
  const velho = await app.api('POST', `/orcamentos/${pedido}/aceitar`, { valorCentavos: 100000 }, carla.token);
  assert.equal(velho.status, 409); assert.equal(velho.dados.codigo, 'valor_mudou'); assert.equal(velho.dados.valorCentavos, 900000);
  const certo = await app.api('POST', `/orcamentos/${pedido}/aceitar`, { valorCentavos: 900000 }, carla.token);
  assert.equal(certo.status, 200, JSON.stringify(certo.dados));
  // depois de fechado, uma proposta nova não reabre o pedido
  const reabrir = await app.api('POST', `/orcamentos/${pedido}/proposta`, { valorCentavos: 1000 }, ana.token);
  assert.equal(reabrir.status, 409);
  assert.equal((await consulta('SELECT status, proposta_centavos FROM orcamentos WHERE id = $1', [pedido])).rows[0].status, 'fechado');
});

test('excluir a conta apaga também as fotos (anúncio, perfil e logo) do disco', async () => {
  const dona = await app.entrar('(66) 99999-2110', 'fornecedor', 'Dona das Fotos');
  const a = (await app.api('POST', '/anuncios', ANUNCIO, dona.token)).dados.id;
  const f1 = await app.api('POST', `/anuncios/${a}/fotos`, { base64: png }, dona.token);
  const f2 = await app.api('POST', '/me/fotos', { base64: png }, dona.token);
  const f3 = await app.api('POST', '/me/logo', { base64: png }, dona.token);
  const nomes = [f1.dados.url, f2.dados.url, f3.dados.logo].map((u) => path.join(PASTA_FOTOS, path.basename(u)));
  for (const n of nomes) assert.equal(fs.existsSync(n), true, `existe antes: ${n}`);
  assert.equal((await app.api('DELETE', '/me', null, dona.token)).status, 200);
  for (const n of nomes) assert.equal(fs.existsSync(n), false, `sumiu depois: ${n}`);
});

test('denunciar a pessoa do chat: só quem conversou, uma aberta por vez, a equipe vê o trecho e pode suspender', async () => {
  const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
  const dono = await app.entrar('(66) 99999-2120', 'fornecedor', 'Dono do Anuncio');
  const cliente = await app.entrar('(66) 99999-2121', 'contratante', 'Cliente Ofendido');
  const estranho = await app.entrar('(66) 99999-2122', 'contratante', 'Estranho Qualquer');
  const anuncio = (await app.api('POST', '/anuncios', { ...ANUNCIO, titulo: 'Colheitadeira de aluguel' }, dono.token)).dados.id;
  const conversa = (await app.api('POST', '/conversas', { anuncioId: anuncio }, cliente.token)).dados.id;
  await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'Bom dia, tem disponibilidade?' }, cliente.token);
  await app.api('POST', `/conversas/${conversa}/mensagens`, { corpo: 'Tenho sim, qual dia?' }, dono.token);
  // o chat informa quem é a outra pessoa (o app precisa do número para denunciar/bloquear)
  const aberta = (await app.api('GET', `/conversas/${conversa}/mensagens`, null, cliente.token)).dados.conversa;
  assert.equal(aberta.outroId, Number(dono.id));

  const corpo = { motivo: 'ofensivo', detalhe: 'Me xingou na conversa.', conversaId: conversa };
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, corpo)).status, 401, 'precisa de conta');
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, { ...corpo, motivo: 'xxx' }, cliente.token)).dados.codigo, 'motivo');
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, { ...corpo, detalhe: 'x'.repeat(501) }, cliente.token)).dados.codigo, 'detalhe');
  assert.equal((await app.api('POST', `/usuarios/${cliente.id}/denuncias`, corpo, cliente.token)).status, 400, 'não dá para denunciar a si mesmo');
  assert.equal((await app.api('POST', '/usuarios/abc/denuncias', corpo, cliente.token)).status, 404, 'id que não é número');
  assert.equal((await app.api('POST', '/usuarios/abc/bloqueio', null, cliente.token)).status, 404, 'bloqueio com id que não é número não vira erro 500');
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, corpo, estranho.token)).dados.codigo, 'sem_conversa', 'estranho não denuncia quem nunca falou com ele');
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, { ...corpo, conversaId: 999999 }, cliente.token)).dados.codigo, 'sem_conversa');

  const feita = await app.api('POST', `/usuarios/${dono.id}/denuncias`, corpo, cliente.token);
  assert.equal(feita.status, 201, JSON.stringify(feita.dados));
  assert.equal((await app.api('POST', `/usuarios/${dono.id}/denuncias`, corpo, cliente.token)).status, 409, 'só uma aberta por pessoa');

  assert.equal((await app.api('GET', '/admin/denuncias-pessoas')).status, 404, 'sem a chave da equipe não existe');
  const fila = (await app.api('GET', '/admin/denuncias-pessoas', null, null, EQUIPE)).dados.itens;
  assert.equal(fila.length, 1);
  assert.equal(fila[0].denunciado, 'Dono do Anuncio'); assert.equal(fila[0].denunciante, 'Cliente Ofendido');
  assert.ok(fila[0].trecho.some((m) => m.quem === 'denunciante' && m.texto.includes('Bom dia')), 'a equipe vê o trecho recente da conversa');
  assert.equal((await app.api('GET', '/admin/resumo', null, null, EQUIPE)).dados.denunciasPessoasAbertas, 1);

  assert.equal((await app.api('POST', `/admin/denuncias-pessoas/${fila[0].id}/resolver`, { decisao: 'procedente' }, null, EQUIPE)).status, 400, 'procedente pede a ação');
  const decidida = await app.api('POST', `/admin/denuncias-pessoas/${fila[0].id}/resolver`, { decisao: 'procedente', acao: 'suspender_usuario' }, null, EQUIPE);
  assert.equal(decidida.status, 200, JSON.stringify(decidida.dados));
  assert.equal((await consulta('SELECT suspenso_em FROM usuarios WHERE id = $1', [dono.id])).rows[0].suspenso_em != null, true);
  assert.equal((await app.api('POST', `/admin/denuncias-pessoas/${fila[0].id}/resolver`, { decisao: 'improcedente' }, null, EQUIPE)).status, 404, 'já decidida');
  assert.equal((await app.api('GET', '/admin/denuncias-pessoas', null, null, EQUIPE)).dados.itens.length, 0);

  // quem fez a denúncia vê isso no arquivo de dados dela
  const meus = await app.api('GET', '/me/dados', null, cliente.token);
  assert.equal(meus.status, 200);
  assert.equal(meus.dados.denunciasDePessoasQueFiz.length, 1);
});

test('páginas públicas exigidas pelas lojas: termos, privacidade, suporte e exclusão de conta abrem sem login', async () => {
  const ler = async (caminho) => { const r = await fetch(app.base + caminho); return { status: r.status, tipo: r.headers.get('content-type'), texto: await r.text() }; };
  const termos = await ler('/termos');
  assert.equal(termos.status, 200); assert.match(termos.tipo, /html/);
  assert.match(termos.texto, /TERMOS DE USO/); assert.doesNotMatch(termos.texto, /POLÍTICA DE PRIVACIDADE/, 'termos e privacidade são páginas separadas');
  const priv = await ler('/privacidade');
  assert.equal(priv.status, 200); assert.match(priv.texto, /POLÍTICA DE PRIVACIDADE/); assert.match(priv.texto, /Documento de identidade/, 'cita os dados que o app realmente coleta');
  const excluir = await ler('/excluir-conta');
  assert.equal(excluir.status, 200); assert.match(excluir.texto, /Excluir minha conta/);
  assert.equal((await ler('/suporte')).status, 200);
  // texto do usuário/ambiente nunca vira HTML solto
  process.env.SUPORTE_EMAIL = 'x"><script>alert(1)</script>@ex.com';
  try { assert.doesNotMatch((await ler('/suporte')).texto, /<script>alert/); } finally { delete process.env.SUPORTE_EMAIL; }
});

test('o app mostra a mensagem do servidor: erros do banco de dados não derrubam o processo (pool tem ouvinte de erro)', async () => {
  assert.ok(pool.listenerCount('error') >= 1);
});
