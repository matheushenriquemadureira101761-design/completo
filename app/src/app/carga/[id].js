import { useCallback, useEffect, useState } from 'react';
import { View, Text, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import { Botao, Mensagem, Texto } from '../../componentes/ui';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { dataCurta } from '../../lib/util';
import { cor, fonte, raio } from '../../tema';

/** Uma carga minha: ofertas dos motoristas (aceitar ou recusar) e motoristas na estrada que combinam (chamar). */
export default function Carga() {
  const { id } = useLocalSearchParams();
  const [ofertas, setOfertas] = useState(null);
  const [rotas, setRotas] = useState(null);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const [o, r] = await Promise.all([api(`/cargas/${id}/interesses`), api(`/cargas/${id}/rotas`)]);
      setOfertas(o.itens ?? []); setRotas(r.itens ?? []);
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, [id]);
  useEffect(() => { carregar(); }, [carregar]);

  async function agir(chave, caminho, corpo) {
    setErro(null); setOcupado(chave);
    try { return await api(caminho, { metodo: 'POST', corpo }); }
    catch (e) { if (!(await tratarErroDeAcesso(e))) { setErro(e.message); if (e.dados?.codigo === 'valor_mudou') carregar(); } return null; }
    finally { setOcupado(null); }
  }
  const aceitar = (o) => Alert.alert('Aceitar esta oferta?', `${o.motorista.linha} leva por ${o.valor}. As outras ofertas serão recusadas e o negócio fica em "Meus negócios".`, [
    { text: 'Voltar', style: 'cancel' },
    { text: 'Aceitar', onPress: async () => { const r = await agir(`a${o.id}`, `/interesses/${o.id}/aceitar`, { valorCentavos: o.valorCentavos }); if (r) router.replace('/meus-negocios'); } },
  ]);
  async function recusar(o) { if (await agir(`r${o.id}`, `/interesses/${o.id}/recusar`)) carregar(); }
  async function chamar(r) { const x = await agir(`c${r.rotaId}`, `/cargas/${id}/convite`, { rotaId: r.rotaId }); if (x) router.push(`/chat/${x.conversaId}`); }
  async function cancelarCarga() { if (await agir('x', `/cargas/${id}/cancelar`)) router.back(); }

  return (
    <Tela compacto titulo="Minha carga" subtitulo="Ofertas e motoristas na estrada">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {ofertas === null && !erro && <ActivityIndicator color={cor.dourado} />}

      <Text style={estilos.secao}>Ofertas recebidas</Text>
      {ofertas?.length === 0 && <Texto suave>Ninguém fez oferta ainda. Chame um motorista abaixo ou espere.</Texto>}
      {ofertas?.map((o) => (
        <View key={o.id} style={estilos.cartao}>
          <Text style={estilos.nome}>{o.valor}</Text>
          <Text style={estilos.detalhe}>{o.motorista.linha}{o.motorista.nota != null ? ` · nota ${String(o.motorista.nota).replace('.', ',')} (${o.motorista.avaliacoes})` : ' · novo na AGROVINC'}</Text>
          {o.veiculo ? <Text style={estilos.detalhe}>{o.veiculo}</Text> : null}
          {o.status === 'enviada' ? (<>
            <Botao titulo="Aceitar oferta" aoTocar={() => aceitar(o)} carregando={ocupado === `a${o.id}`} />
            <Botao tipo="link" titulo="Recusar" aoTocar={() => recusar(o)} carregando={ocupado === `r${o.id}`} />
          </>) : <Text style={[estilos.status, { color: o.status === 'aceita' ? cor.ok : cor.textoApagado }]}>{o.status === 'aceita' ? 'Aceita' : 'Recusada'}</Text>}
        </View>
      ))}

      <Text style={estilos.secao}>Motoristas passando por esse trecho</Text>
      {rotas?.length === 0 && <Texto suave>Nenhum motorista com rota publicada combina agora.</Texto>}
      {rotas?.map((r) => (
        <View key={r.rotaId} style={estilos.cartao}>
          <Text style={estilos.nome}>{r.motorista}</Text>
          <Text style={estilos.detalhe}>{r.veiculo}</Text>
          <Text style={estilos.detalhe}>{r.origem} → {r.destino} · saída {dataCurta(r.saida)}</Text>
          <Botao tipo="contorno" titulo="Chamar para levar" aoTocar={() => chamar(r)} carregando={ocupado === `c${r.rotaId}`} />
        </View>
      ))}
      <Botao tipo="link" titulo="Cancelar esta carga" aoTocar={() => Alert.alert('Cancelar a carga?', 'As ofertas pendentes serão recusadas.', [{ text: 'Voltar', style: 'cancel' }, { text: 'Cancelar carga', style: 'destructive', onPress: cancelarCarga }])} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  secao: { fontFamily: fonte.titulo, fontSize: 17, color: cor.texto, marginTop: 6 },
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 6 },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  status: { fontFamily: fonte.forte, fontSize: 13 },
});
