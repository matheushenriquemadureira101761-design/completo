import { useCallback, useState } from 'react';
import { View, Text, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { dataCurta } from '../lib/util';
import { cor, fonte, raio } from '../tema';

const reais = (c) => (c == null ? 'Valor a combinar' : `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
const COR_ESTADO = { contratado: cor.verde, em_andamento: cor.dourado, aguardando_confirmacao: cor.dourado, concluido: cor.ok, cancelado: cor.textoApagado };

/** Negócios fechados (operações): o que foi combinado e em que passo está. Tudo guardado no servidor. */
export default function MeusNegocios() {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const carregar = useCallback(() => {
    api('/operacoes').then((r) => setLista(r.itens)).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []);
  useFocusEffect(carregar);

  async function acao(op, caminho, corpo) {
    setErro(null); setOcupado(op.id);
    try { await api(`/operacoes/${op.id}/${caminho}`, { metodo: 'POST', corpo }); carregar(); return true; }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); return false; } finally { setOcupado(null); }
  }

  // Iniciar é um ato explícito do motorista, e a localização só é compartilhada se ele autorizar aqui.
  function iniciar(op) {
    Alert.alert('Iniciar o transporte?', 'Quer compartilhar sua localização com quem contratou, só durante este transporte? Quem acompanha pelo GPS precisa ter o Plano Básico.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Iniciar sem GPS', onPress: () => acao(op, 'iniciar', { compartilharLocalizacao: false }) },
      { text: 'Iniciar e compartilhar', onPress: async () => { if (await acao(op, 'iniciar', { compartilharLocalizacao: true })) router.push(`/transporte/${op.id}`); } },
    ]);
  }
  const entregar = (op) => Alert.alert('Informar a entrega?', 'Quem contratou vai receber um aviso para confirmar o recebimento.', [
    { text: 'Ainda não', style: 'cancel' }, { text: 'Informar entrega', onPress: () => acao(op, 'entregar') },
  ]);
  const confirmar = (op) => Alert.alert('Confirmar o recebimento?', 'Isso conclui o negócio e libera as avaliações.', [
    { text: 'Ainda não', style: 'cancel' }, { text: 'Confirmar', onPress: () => acao(op, 'confirmar') },
  ]);
  const cancelar = (op) => Alert.alert('Cancelar o negócio?', 'Só dá para cancelar antes de o transporte começar. A outra pessoa será avisada.', [
    { text: 'Voltar', style: 'cancel' }, { text: 'Cancelar negócio', style: 'destructive', onPress: () => acao(op, 'cancelar') },
  ]);

  return (
    <Tela compacto titulo="Meus negócios" subtitulo="O que você já combinou">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && <Texto centro>Quando uma proposta for aceita, o negócio aparece aqui.</Texto>}
      {lista?.map((op) => (
        <View key={op.id} style={estilos.cartao}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text style={estilos.titulo} numberOfLines={2}>{op.titulo}</Text>
            <Text style={[estilos.estado, { color: COR_ESTADO[op.estado] }]}>{op.estadoNome}</Text>
          </View>
          <Text style={estilos.detalhe}>{op.papel === 'contratante' ? `Com ${op.outroNome ?? 'quem oferece'}` : `Para ${op.outroNome ?? 'cliente'}`}{op.motorista && op.papel !== 'motorista' ? ` · motorista: ${op.motorista}` : ''}{op.papel === 'motorista' ? ' · você é o motorista' : ''}</Text>
          {(op.origem || op.destino) ? <Text style={estilos.detalhe}>{op.origem ?? 'Origem a combinar'} → {op.destino ?? 'destino a combinar'}</Text> : null}
          {op.cargaNome ? <Text style={estilos.detalhe}>Carga: {op.cargaNome}</Text> : null}
          {op.dataServico ? <Text style={estilos.detalhe}>Data: {dataCurta(op.dataServico)}{op.dataFim ? ` a ${dataCurta(op.dataFim)}` : ''}</Text> : null}
          <Text style={estilos.valor}>{reais(op.valorCentavos)}</Text>

          {op.acoes.includes('iniciar') && <Botao titulo="Iniciar transporte" aoTocar={() => iniciar(op)} carregando={ocupado === op.id} />}
          {['prestador', 'motorista'].includes(op.papel) && op.estado === 'em_andamento' && op.compartilhaGps && <Botao tipo="contorno" titulo="Compartilhar localização" aoTocar={() => router.push(`/transporte/${op.id}`)} />}
          {op.acoes.includes('entregar') && <Botao titulo="Informar entrega" aoTocar={() => entregar(op)} carregando={ocupado === op.id} />}
          {op.acoes.includes('confirmar') && <Botao titulo="Confirmar recebimento" aoTocar={() => confirmar(op)} carregando={ocupado === op.id} />}
          {op.papel === 'contratante' && ['em_andamento', 'aguardando_confirmacao'].includes(op.estado) && op.compartilhaGps && (
            <Botao tipo="contorno" titulo="Acompanhar a carga" aoTocar={() => router.push(`/acompanhar/${op.id}`)} />
          )}
          {op.podeAvaliar && <Botao tipo="contorno" titulo={op.papel === 'contratante' ? 'Avaliar quem ofereceu' : 'Avaliar quem contratou'}
            aoTocar={() => router.push({ pathname: `/avaliar/${op.id}`, params: { operacao: '1', titulo: op.titulo, nome: op.outroNome ?? '' } })} />}
          {op.acoes.includes('cancelar') && <Botao tipo="link" titulo="Cancelar negócio" aoTocar={() => cancelar(op)} />}
        </View>
      ))}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 6 },
  titulo: { flex: 1, fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  estado: { fontFamily: fonte.forte, fontSize: 12 },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  valor: { fontFamily: fonte.forte, fontSize: 16, color: cor.texto, marginVertical: 4 },
});
