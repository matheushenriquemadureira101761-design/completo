// Gestão de frotas (Plano Pró): liberação pela equipe, equipe com papéis, motorista designado e permissões no negócio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { prepararAmbiente, subirApp, ANUNCIO } from './apoio.js';

prepararAmbiente();
const { pool, consulta } = await import('../src/db.js');
const { agoraLocal, somarDias } = await import('../src/lib/datas.js');
let app; let dono; let gestor; let motorista; let outro; let cliente; let veiculo; let idAnuncio;
const EQUIPE = { 'X-Admin-Token': process.env.ADMIN_TOKEN };
const hoje = agoraLocal('America/Cuiaba').data;
const post = (t, c, b) => app.api('POST', c, b ?? null, t);
const frota = async (t) => (await app.api('GET', '/frota', null, t)).dados;

async function negocio(dia) {
  const p = await post(cliente.token, `/anuncios/${idAnuncio}/orcamentos`, { carga: 'graos', dataDesejada: dia });
  assert.equal(p.status, 201, JSON.stringify(p.dados));
  await post(dono.token, `/orcamentos/${p.dados.id}/proposta`, { valorCentavos: 600000 });
  const a = await post(cliente.token, `/orcamentos/${p.dados.id}/aceitar`);
  assert.equal(a.status, 200, JSON.stringify(a.dados));
  return a.dados.operacaoId;
}

before(async () => {
  app = await subirApp();
  await consulta('TRUNCATE veiculos, rotas_estrada, pedidos_carga, interesses_carga, conversas, operacoes, anuncios, orcamentos, avaliacoes, avaliacoes_contratantes, frota_membros RESTART IDENTITY CASCADE');
  dono = await app.entrar('(66) 99999-9001', 'fornecedor', 'Transportes Dono');
  gestor = await app.entrar('(66) 99999-9002', 'contratante', 'Gina Gestora');
  motorista = await app.entrar('(66) 99999-9003', 'contratante', 'Mauro Motorista');
  outro = await app.entrar('(66) 99999-9004', 'contratante', 'Outro Motorista');
  cliente = await app.entrar('(66) 99999-9005', 'contratante', 'Cliente Final');
  veiculo = (await post(dono.token, '/veiculos', { tipo: 'graneleiro', marcaModelo: 'Randon Frota', capacidadeKg: 30000 })).dados.id;
  idAnuncio = (await post(dono.token, '/anuncios', { ...ANUNCIO, categoria: 'fretes', titulo: 'Frete de grãos da frota', precoCentavos: 900, unidade: 'km', veiculoId: veiculo })).dados.id;
});
after(async () => { app.servidor.close(); await pool.end(); });

test('sem Pró não há frota: tudo é opcional e nada aparece', async () => {
  const f = await frota(dono.token);
  assert.equal(f.ativa, false);
  assert.equal((await app.api('GET', '/me', null, dono.token)).dados.frota, null);
  const r = await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9002', papel: 'gestor' });
  assert.equal(r.status, 403);
  assert.equal(r.dados.codigo, 'so_dono');
  assert.equal((await app.api('GET', '/frota/relatorio', null, dono.token)).status, 403);
});

test('a equipe libera o Pró por uma data (e tira); o /me mostra o plano e o papel', async () => {
  assert.equal((await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: '2099-12-31' })).status, 404, 'sem a chave da equipe a rota não existe');
  assert.equal((await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: 'amanhã' }, null, EQUIPE)).status, 400);
  assert.equal((await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: somarDias(hoje, 60) }, null, EQUIPE)).status, 200);
  const me = (await app.api('GET', '/me', null, dono.token)).dados;
  assert.equal(me.plano, 'pro');
  assert.equal(me.planoNome, 'Pró');
  assert.equal(me.frota, 'dono');
  assert.equal((await app.api('GET', `/admin/usuarios/${dono.id}`, null, null, EQUIPE)).dados.proAte, somarDias(hoje, 60));
  // o Pró herda os benefícios do Básico (WhatsApp e GPS)
  const a = (await app.api('GET', '/anuncios?raio=300', null, cliente.token)).dados.itens[0];
  assert.ok(a);
  await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: somarDias(hoje, -1) }, null, EQUIPE);
  assert.equal((await app.api('GET', '/me', null, dono.token)).dados.plano, 'gratuito', 'Pró vencido volta ao Gratuito');
  await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: somarDias(hoje, 60) }, null, EQUIPE);
});

test('convite: só pessoas com conta, com papel, e a pessoa precisa aceitar', async () => {
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-0000', papel: 'gestor' })).dados.codigo, 'sem_conta');
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '123', papel: 'gestor' })).dados.codigo, 'celular_invalido');
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9002', papel: 'chefe' })).dados.codigo, 'papel');
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9001', papel: 'gestor' })).dados.codigo, 'proprio');

  const g = await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9002', papel: 'gestor' });
  assert.equal(g.status, 201, JSON.stringify(g.dados));
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9002', papel: 'gestor' })).dados.codigo, 'ja_convidado');
  await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9003', papel: 'motorista' });
  await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9004', papel: 'motorista' });

  // antes de aceitar, ninguém tem acesso à frota
  const antes = await frota(gestor.token);
  assert.equal(antes.ativa, false);
  assert.equal(antes.convites.length, 1);
  assert.equal(antes.convites[0].dono, 'Transportes Dono');
  assert.equal((await post(motorista.token, `/frota/convites/${antes.convites[0].id}/aceitar`)).status, 404, 'convite de outra pessoa');
  assert.equal((await post(gestor.token, `/frota/convites/${antes.convites[0].id}/aceitar`)).status, 200);
  const m = (await frota(motorista.token)).convites[0];
  await post(motorista.token, `/frota/convites/${m.id}/aceitar`);
  const o = (await frota(outro.token)).convites[0];
  assert.equal((await post(outro.token, `/frota/convites/${o.id}/recusar`)).status, 200);
  assert.equal((await frota(outro.token)).ativa, false, 'quem recusa não entra');
  assert.equal((await post(dono.token, '/frota/membros', { whatsapp: '(66) 99999-9004', papel: 'motorista' })).status, 201, 'pode convidar de novo depois da recusa');
});

test('permissões por função: o dono vê tudo, o gestor não convida, o motorista só enxerga o próprio papel', async () => {
  const d = await frota(dono.token);
  assert.equal(d.papel, 'dono');
  assert.equal(d.membros.filter((x) => x.status === 'ativo').length, 2);
  assert.ok(d.membros[0].whatsapp, 'o dono vê o WhatsApp da equipe');
  assert.equal(d.veiculos.length, 1);

  const g = await frota(gestor.token);
  assert.equal(g.papel, 'gestor');
  assert.equal(g.membros.every((x) => x.whatsapp === undefined), true, 'o gestor não vê o telefone da equipe');
  assert.equal(g.veiculos.length, 1);
  assert.equal((await post(gestor.token, '/frota/membros', { whatsapp: '(66) 99999-9005', papel: 'motorista' })).dados.codigo, 'so_dono');
  assert.equal((await app.api('GET', '/frota/relatorio', null, gestor.token)).status, 200);

  const m = await frota(motorista.token);
  assert.equal(m.papel, 'motorista');
  assert.ok(m.meuVinculoId, 'o motorista consegue sair da equipe pelo app');
  assert.equal(m.veiculos, undefined);
  assert.equal(m.membros, undefined);
  assert.equal((await app.api('GET', '/frota/relatorio', null, motorista.token)).status, 403);
  assert.equal((await app.api('PATCH', `/frota/veiculos/${veiculo}/motorista`, { motoristaId: motorista.id }, motorista.token)).status, 403);
  assert.equal((await app.api('PATCH', `/frota/veiculos/${veiculo}/motorista`, { motoristaId: motorista.id }, cliente.token)).status, 403, 'quem não é da frota');
});

test('motorista padrão do veículo vale para os negócios novos; só motorista da equipe pode ser designado', async () => {
  assert.equal((await app.api('PATCH', `/frota/veiculos/${veiculo}/motorista`, { motoristaId: cliente.id }, gestor.token)).dados.codigo, 'motorista_invalido');
  assert.equal((await app.api('PATCH', `/frota/veiculos/${veiculo}/motorista`, { motoristaId: gestor.id }, gestor.token)).dados.codigo, 'motorista_invalido', 'gestor não é motorista');
  assert.equal((await app.api('PATCH', `/frota/veiculos/${veiculo}/motorista`, { motoristaId: motorista.id }, gestor.token)).status, 200);
  assert.equal((await frota(dono.token)).veiculos[0].motorista, 'Mauro Motorista');

  const op = await negocio(somarDias(hoje, 3));
  globalThis.__op = op;
  const f = await frota(dono.token);
  assert.equal(f.operacoes.find((o) => o.id === op).motorista, 'Mauro Motorista');
});

test('o motorista designado inicia, envia o GPS e informa a entrega; não confirma, não cancela, não avalia', async () => {
  const op = globalThis.__op;
  const visto = (await app.api('GET', '/operacoes', null, motorista.token)).dados.itens.find((o) => o.id === op);
  assert.ok(visto, 'o negócio aparece para o motorista');
  assert.equal(visto.papel, 'motorista');
  assert.deepEqual(visto.acoes, ['iniciar']);
  assert.equal((await post(outro.token, `/operacoes/${op}/iniciar`, {})).status, 404, 'motorista não designado não enxerga');
  assert.equal((await post(motorista.token, `/operacoes/${op}/cancelar`)).dados.codigo, 'papel_operacao');

  assert.equal((await post(motorista.token, `/operacoes/${op}/iniciar`, { compartilharLocalizacao: true })).status, 200);
  assert.equal((await post(motorista.token, `/operacoes/${op}/localizacao`, { lat: -14.6, lng: -52.3 })).status, 200);
  assert.equal((await post(motorista.token, `/operacoes/${op}/confirmar`)).status, 403);
  assert.equal((await post(motorista.token, `/operacoes/${op}/entregar`)).status, 200);
  assert.equal((await post(cliente.token, `/operacoes/${op}/confirmar`)).status, 200);
  assert.equal((await post(motorista.token, `/operacoes/${op}/avaliacao`, { nota: 5 })).status, 403, 'quem avalia é a empresa');
  assert.equal((await post(gestor.token, `/operacoes/${op}/avaliacao`, { nota: 4 })).status, 201, 'o gestor age pela empresa');
  assert.equal((await post(dono.token, `/operacoes/${op}/avaliacao`, { nota: 4 })).status, 409, 'uma avaliação por negócio');
});

test('designar motorista em um negócio, relatório e saída da equipe', async () => {
  const op2 = await negocio(somarDias(hoje, 9));
  assert.equal((await app.api('PATCH', `/frota/operacoes/${op2}/motorista`, { motoristaId: null }, dono.token)).status, 200);
  assert.equal((await app.api('GET', '/operacoes', null, motorista.token)).dados.itens.some((o) => o.id === op2), false, 'sem designação, o motorista não vê');
  assert.equal((await app.api('PATCH', `/frota/operacoes/${op2}/motorista`, { motoristaId: motorista.id }, gestor.token)).status, 200);
  assert.equal((await app.api('GET', '/operacoes', null, motorista.token)).dados.itens.some((o) => o.id === op2), true);
  assert.equal((await app.api('PATCH', `/frota/operacoes/${op2}/motorista`, { motoristaId: motorista.id }, cliente.token)).status, 403);
  // negócios da frota aparecem para o gestor, que age pela empresa
  assert.equal((await app.api('GET', '/operacoes', null, gestor.token)).dados.itens.find((o) => o.id === op2).papel, 'prestador');

  const rel = (await app.api('GET', '/frota/relatorio?dias=30', null, dono.token)).dados;
  assert.equal(rel.concluidos, 1);
  assert.equal(rel.valorConcluidoCentavos, 600000);
  assert.equal(rel.negocios.contratado, 1);
  assert.equal(rel.porVeiculo[0].negocios, 2);
  assert.equal(rel.porMotorista[0].motorista, 'Mauro Motorista');

  // o motorista sai da equipe: perde o acesso e o negócio ainda não iniciado fica sem motorista
  const eu = (await frota(dono.token)).membros.find((m) => m.usuarioId === motorista.id);
  assert.equal((await app.api('DELETE', `/frota/membros/${eu.id}`, null, outro.token)).status, 404);
  assert.equal((await app.api('DELETE', `/frota/membros/${eu.id}`, null, motorista.token)).status, 200, 'a própria pessoa pode sair');
  assert.equal((await frota(motorista.token)).ativa, false);
  assert.equal((await app.api('GET', '/operacoes', null, motorista.token)).dados.itens.length, 0);
  assert.equal((await frota(dono.token)).operacoes.find((o) => o.id === op2).motorista, null);
  assert.equal((await frota(dono.token)).veiculos[0].motorista, null, 'o veículo deixa de ter esse motorista padrão');
});

test('Pró vencido: a equipe perde o acesso à frota, e o histórico fica guardado', async () => {
  await app.api('POST', `/admin/usuarios/${dono.id}/pro`, { ate: somarDias(hoje, -1) }, null, EQUIPE);
  assert.equal((await frota(gestor.token)).ativa, false);
  assert.equal((await post(gestor.token, `/operacoes/${globalThis.__op}/iniciar`, {})).status, 404, 'sem Pró, o gestor deixa de agir pela empresa');
  assert.equal((await consulta('SELECT COUNT(*)::int AS n FROM operacoes')).rows[0].n, 2, 'nenhum negócio é apagado');
});
