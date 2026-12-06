import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Botao } from './ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { cor, fonte, raio } from '../tema';

// Alert com botões não existe no navegador: lá a confirmação é automática (no celular, pergunta de verdade).
const perguntar = (titulo, texto, botoes) => (Platform.OS === 'web' ? botoes.find((b) => b.padrao)?.onPress?.() : Alert.alert(titulo, texto, botoes));

/** O próximo passo do negócio, dentro do chat: iniciar a corrida, abrir o mapa, informar a entrega, confirmar, avaliar. */
export default function BarraNegocio({ negocio, aoMudar }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(null);
  if (!negocio) return null;

  async function acao(id, caminho, corpo) {
    setErro(null); setOcupado(true);
    try { await api(`/operacoes/${id}/${caminho}`, { metodo: 'POST', corpo }); await aoMudar(); return true; }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); return false; } finally { setOcupado(false); }
  }

  if (negocio.tipo === 'pedido') {
    const { papel } = negocio.pedido;
    return (
      <View style={estilos.caixa}>
        <Text style={estilos.titulo}>{papel === 'prestador' ? 'Pedido de orçamento recebido' : 'Seu pedido foi enviado'}</Text>
        <Text style={estilos.texto}>{papel === 'prestador' ? 'Responda com um valor para fechar o negócio.' : 'Quando a proposta chegar, você aceita e o negócio começa.'}</Text>
        <Botao tipo="contorno" titulo={papel === 'prestador' ? 'Ver o pedido e responder' : 'Ver meus pedidos'} aoTocar={() => router.push('/(abas)/pedidos')} />
      </View>
    );
  }

  const op = negocio.operacao;
  const faz = op.papel === 'prestador' || op.papel === 'motorista';
  const iniciar = () => perguntar('Iniciar a corrida?', 'Quer compartilhar sua localização com quem contratou, só durante este transporte? Quem acompanha pelo GPS precisa ter o Plano Básico.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Iniciar sem GPS', onPress: () => acao(op.id, 'iniciar', { compartilharLocalizacao: false }) },
    { text: 'Iniciar e compartilhar', padrao: true, onPress: async () => { if (await acao(op.id, 'iniciar', { compartilharLocalizacao: true })) router.push(`/transporte/${op.id}`); } },
  ]);
  const entregar = () => perguntar('Informar a entrega?', 'Quem contratou vai receber um aviso para confirmar o recebimento.', [
    { text: 'Ainda não', style: 'cancel' }, { text: 'Informar entrega', padrao: true, onPress: () => acao(op.id, 'entregar') },
  ]);
  const confirmar = () => perguntar('Confirmar o recebimento?', 'Isso conclui o negócio e libera as avaliações.', [
    { text: 'Ainda não', style: 'cancel' }, { text: 'Confirmar', padrao: true, onPress: () => acao(op.id, 'confirmar') },
  ]);

  const rota = op.origem && op.destino ? `${op.origem} → ${op.destino}` : null;
  return (
    <View style={estilos.caixa} accessibilityLiveRegion="polite">
      <Text style={estilos.titulo}>{op.titulo}</Text>
      <Text style={estilos.texto}>{op.estadoNome}{rota ? ` · ${rota}` : ''}</Text>
      {erro ? <Text style={[estilos.texto, { color: cor.erro }]}>{erro}</Text> : null}
      {faz && op.acoes.includes('iniciar') && <Botao titulo="Iniciar a corrida" aoTocar={iniciar} carregando={ocupado} />}
      {faz && op.estado === 'em_andamento' && op.compartilhaGps && <Botao tipo="contorno" titulo="Abrir o mapa e compartilhar localização" aoTocar={() => router.push(`/transporte/${op.id}`)} />}
      {faz && op.acoes.includes('entregar') && <Botao titulo="Informar a entrega" aoTocar={entregar} carregando={ocupado} />}
      {op.papel === 'contratante' && op.estado === 'em_andamento' && <Botao tipo="contorno" titulo={op.compartilhaGps ? 'Acompanhar no mapa' : 'Transporte em andamento (sem GPS)'} aoTocar={() => router.push(`/acompanhar/${op.id}`)} desligado={!op.compartilhaGps} />}
      {op.acoes.includes('confirmar') && <Botao titulo="Confirmar que recebi" aoTocar={confirmar} carregando={ocupado} />}
      {op.podeAvaliar && <Botao tipo="contorno" titulo="Avaliar" aoTocar={() => router.push({ pathname: `/avaliar/${op.id}`, params: { operacao: '1', titulo: op.titulo, nome: '' } })} />}
      <Botao tipo="link" titulo="Ver em Meus negócios" aoTocar={() => router.push('/meus-negocios')} />
    </View>
  );
}

const estilos = {
  caixa: { marginHorizontal: 12, marginTop: 8, padding: 12, borderRadius: raio.cartao, backgroundColor: cor.verdeClaro, borderWidth: 1, borderColor: cor.borda, gap: 6 },
  titulo: { fontFamily: fonte.forte, fontSize: 14, color: cor.texto },
  texto: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoSuave, lineHeight: 17 },
};
