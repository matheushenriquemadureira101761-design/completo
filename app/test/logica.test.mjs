import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extrairCodigo, dataCurta, proximosDias, reaisParaCentavos } from '../src/lib/util.js';
import { telaDaSituacao } from '../src/servicos/rota.js';

test('acha o código no que a pessoa colou', () => {
  assert.equal(extrairCodigo('482193', 6), '482193');
  assert.equal(extrairCodigo('4821931234', 6), '482193');
  assert.equal(extrairCodigo('482193 é o seu código de acesso da AGROVINC. Por segurança, não compartilhe.', 6), '482193');
  assert.equal(extrairCodigo('AGROVINC: seu código de acesso é 073051. Vale 10 min.', 6), '073051');
  assert.equal(extrairCodigo('4 8 2 1 9 3', 6), '482193');
  assert.equal(extrairCodigo('48a', 6), '48');
  assert.equal(extrairCodigo('', 6), '');
});

test('cada situação abre a tela certa', () => {
  assert.equal(telaDaSituacao({ estado: 'teste' }), '/inicio');
  assert.equal(telaDaSituacao({ estado: 'ativa' }), '/inicio');
  assert.equal(telaDaSituacao({ estado: 'vence_hoje' }), '/inicio');
  assert.equal(telaDaSituacao({ estado: 'atrasada' }), '/inicio');
  assert.equal(telaDaSituacao({ estado: 'teste_terminou' }), '/inicio', 'o Gratuito é para sempre: fim do teste não bloqueia');
  assert.equal(telaDaSituacao({ estado: 'pausada' }), '/inicio', 'vencimento só volta ao Gratuito');
  assert.equal(telaDaSituacao(undefined), '/entrada');
  assert.equal(dataCurta('2026-11-08'), '08/11');
});

test('regras do app são idênticas às do servidor', () => {
  for (const f of ['validacao.js', 'dadosBrasil.js']) {
    assert.equal(fs.readFileSync(`src/lib/${f}`, 'utf8'), fs.readFileSync(`../backend/src/lib/${f}`, 'utf8'), `${f} diferente do servidor`);
  }
});

test('próximos dias para escolher a data (domingo, 04/10/2026)', () => {
  const d = proximosDias(5, new Date(2026, 9, 4));
  assert.deepEqual(d.map((x) => x.dia), ['hoje', 'seg', 'ter', 'qua', 'qui']);
  assert.equal(d[4].data, '2026-10-08');
  assert.equal(d[4].rotulo, 'qui, 08/10');
  const virada = proximosDias(3, new Date(2026, 11, 31));
  assert.deepEqual(virada.map((x) => x.data), ['2026-12-31', '2027-01-01', '2027-01-02']);
});

test('segmentos: "Pesquisar tudo" não manda filtro, e os exemplos não se misturam', async () => {
  const { segmentoParaApi, segmentoOuTudo, categoriaDaTela, AJUDA_SEGMENTO } = await import('../src/servicos/segmentos.js');
  assert.equal(segmentoParaApi('tudo'), undefined);
  assert.equal(segmentoParaApi('agronegocio'), 'agronegocio');
  assert.equal(segmentoOuTudo('qualquer'), 'tudo');
  assert.equal(categoriaDaTela('Frete'), 'fretes');
  assert.equal(categoriaDaTela('máquina'), 'maquinas');
  assert.equal(categoriaDaTela('serviço'), 'servicos');
  assert.equal(categoriaDaTela(undefined), '');
  assert.doesNotMatch(JSON.stringify(AJUDA_SEGMENTO.agronegocio), /geladeira/i);
  assert.doesNotMatch(JSON.stringify(AJUDA_SEGMENTO.cargas_gerais), /soja/i);
});

test('datas em texto: somar dias, virar mês e ano, e escrever por extenso', async () => {
  const { somarDiasTexto, diasEntre, dataLonga, hojeLocal, chaveData, nomeDoDia } = await import('../src/lib/datasTexto.js');
  assert.equal(somarDiasTexto('2026-12-30', 3), '2027-01-02');
  assert.equal(somarDiasTexto('2026-03-01', -1), '2026-02-28');
  assert.equal(somarDiasTexto('2028-02-28', 1), '2028-02-29', 'ano bissexto');
  assert.equal(diasEntre('2026-12-22', '2027-01-21'), 30);
  assert.equal(diasEntre('2026-11-01', '2026-11-01'), 0);
  assert.equal(diasEntre('2026-12-10', '2026-12-05'), -5);
  assert.equal(dataLonga('2026-12-22'), 'ter, 22/12/2026');
  assert.equal(nomeDoDia('2026-12-25'), 'sexta');
  assert.equal(dataLonga(null), '');
  assert.equal(chaveData(2026, 0, 5), '2026-01-05');
  assert.equal(hojeLocal(new Date(2026, 11, 22, 23, 59)), '2026-12-22', 'perto da meia-noite continua no mesmo dia');
});

test('cada aviso leva para a tela certa quando a pessoa toca', async () => {
  const { destinoDoAviso } = await import('../src/servicos/avisos.js');
  assert.equal(destinoDoAviso({ tipo: 'chat', dados: { conversaId: 7 } }), '/chat/7');
  assert.equal(destinoDoAviso({ tipo: 'chat', dados: {} }), '/conversas');
  assert.equal(destinoDoAviso({ tipo: 'rota', dados: { cargaId: 4 } }), '/carga/4', 'motorista na rota do dono da carga');
  assert.equal(destinoDoAviso({ tipo: 'rota', dados: { rotaId: 2 } }), '/estrada', 'alerta de cidade');
  assert.equal(destinoDoAviso({ tipo: 'carga', dados: { rotaId: 9 } }), '/retorno/9');
  assert.equal(destinoDoAviso({ tipo: 'frota' }), '/frota');
  assert.equal(destinoDoAviso({ tipo: 'seguranca' }), '/editar-perfil');
  assert.equal(destinoDoAviso({ tipo: 'desconhecido' }), null);
});

test('valor em reais digitado vira centavos sem errar a vírgula nem o ponto', () => {
  assert.equal(reaisParaCentavos('8.500,00'), 850000);
  assert.equal(reaisParaCentavos('8500,50'), 850050);
  assert.equal(reaisParaCentavos('8500.50'), 850050, 'ponto como decimal não pode virar 100 vezes mais');
  assert.equal(reaisParaCentavos('8.500'), 850000);
  assert.equal(reaisParaCentavos('R$ 1.200,5'), 120050);
  assert.equal(reaisParaCentavos('150'), 15000);
  assert.ok(Number.isNaN(reaisParaCentavos('')));
  assert.ok(Number.isNaN(reaisParaCentavos('abc')));
  assert.ok(Number.isNaN(reaisParaCentavos('1.2.3')));
});
