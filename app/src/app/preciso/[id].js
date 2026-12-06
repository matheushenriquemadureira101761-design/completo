import { useCallback, useEffect, useState } from 'react';
import { View, Text, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import { Botao, Mensagem, Texto } from '../../componentes/ui';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { cor, fonte, raio, sombra } from '../../tema';

/** Respostas ao meu pedido: aceitar uma fecha o negócio e recusa as outras. */
export default function RespostasDoPedido() {
  const { id } = useLocalSearchParams();
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const carregar = useCallback(async () => {
    try { setItens((await api(`/demandas/${id}/propostas`)).itens ?? []); } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, [id]);
  useEffect(() => { carregar(); }, [carregar]);

  const aceitar = (p) => Alert.alert('Aceitar esta resposta?', `${p.fornecedor.nome} faz por ${p.valor}. As outras respostas serão recusadas e o negócio fica em "Meus negócios".`, [
    { text: 'Voltar', style: 'cancel' },
    { text: 'Aceitar', onPress: async () => { setOcupado(p.id); try { await api(`/propostas-demanda/${p.id}/aceitar`, { metodo: 'POST', corpo: { valorCentavos: p.valorCentavos } }); router.replace('/meus-negocios'); } catch (e) { setErro(e.message); setOcupado(null); if (e.dados?.codigo === 'valor_mudou') carregar(); } } },
  ]);
  async function recusar(p) { setOcupado(p.id); try { await api(`/propostas-demanda/${p.id}/recusar`, { metodo: 'POST' }); await carregar(); } catch (e) { setErro(e.message); } finally { setOcupado(null); } }

  return (
    <Tela compacto titulo="Respostas" subtitulo="Escolha quem vai atender você">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {itens === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {itens?.length === 0 && <Texto centro>Ainda ninguém respondeu. Quem tem o que você precisa, por perto, já foi avisado.</Texto>}
      {itens?.map((p) => (
        <View key={p.id} style={estilos.cartao}>
          <Text style={estilos.valor}>{p.valor}</Text>
          <Text style={estilos.nome}>{p.fornecedor.nome}{p.fornecedor.profissao ? ` — ${p.fornecedor.profissao}` : ''}</Text>
          <Text style={estilos.detalhe}>{p.fornecedor.nota != null ? `Nota ${String(p.fornecedor.nota).replace('.', ',')} (${p.fornecedor.avaliacoes})` : 'Novo na AGROVINC'} · {p.anuncio.local}</Text>
          <Text style={estilos.detalhe}>Anúncio: {p.anuncio.titulo}</Text>
          {p.mensagem ? <Text style={estilos.mensagem}>"{p.mensagem}"</Text> : null}
          {p.status === 'enviada' ? (<>
            <Botao titulo="Aceitar e fechar" aoTocar={() => aceitar(p)} carregando={ocupado === p.id} />
            <Botao tipo="link" titulo="Recusar" aoTocar={() => recusar(p)} />
          </>) : <Text style={[estilos.status, { color: p.status === 'aceita' ? cor.ok : cor.textoApagado }]}>{p.status === 'aceita' ? 'Aceita' : 'Recusada'}</Text>}
        </View>
      ))}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 6, ...sombra.suave },
  valor: { fontFamily: fonte.titulo, fontSize: 24, color: cor.dourado },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  mensagem: { fontFamily: fonte.normal, fontSize: 14, color: cor.textoSuave, fontStyle: 'italic' },
  status: { fontFamily: fonte.forte, fontSize: 13 },
});
