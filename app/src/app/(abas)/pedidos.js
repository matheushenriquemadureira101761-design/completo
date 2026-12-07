import { useCallback, useState } from 'react';
import { View, Text, FlatList, Linking, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Botao, Campo, Escolha, Mensagem } from '../../componentes/ui';
import { IconeWhatsApp } from '../../componentes/icones';
import { Estrelas } from '../../componentes/marketplace';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { reaisParaCentavos } from '../../lib/util';
import { cor, fonte } from '../../tema';

const COR_STATUS = { enviado: cor.dourado, respondido: cor.ok, proposta: cor.verde, fechado: cor.ok, recusado: cor.erro, cancelado: cor.textoApagado };

function Pedido({ o, papel, aoMudar }) {
  const [salvando, setSalvando] = useState(false);
  const [propondo, setPropondo] = useState(false);
  const [valor, setValor] = useState('');
  const [erroAcao, setErroAcao] = useState(null);
  const centavos = reaisParaCentavos(valor);
  const valorOk = Number.isInteger(centavos) && centavos > 0;
  async function enviarProposta() {
    if (!valorOk) return;
    setErroAcao(null); setSalvando(true);
    try { await api(`/orcamentos/${o.id}/proposta`, { metodo: 'POST', corpo: { valorCentavos: centavos } }); setPropondo(false); aoMudar(); }
    catch (e) { setErroAcao(e.message); } finally { setSalvando(false); }
  }
  async function conversar() {
    setErroAcao(null);
    try { const r = await api('/conversas', { metodo: 'POST', corpo: { orcamentoId: o.id } }); router.push(`/chat/${r.id}`); }
    catch (e) { setErroAcao(e.message); }
  }
  async function aceitar() {
    setErroAcao(null); setSalvando(true);
    try { await api(`/orcamentos/${o.id}/aceitar`, { metodo: 'POST', corpo: { valorCentavos: o.proposta?.valorCentavos } }); aoMudar(); }
    catch (e) { setErroAcao(e.message); if (e.dados?.codigo === 'valor_mudou') aoMudar(); } finally { setSalvando(false); }
  }
  const mudar = async (status) => {
    setErroAcao(null); setSalvando(true);
    try { await api(`/orcamentos/${o.id}`, { metodo: 'PATCH', corpo: { status } }); aoMudar(); }
    catch (e) { setErroAcao(e.message); } finally { setSalvando(false); }
  };
  return (
    <View style={estilos.cartao}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ flex: 1, fontFamily: fonte.forte, fontSize: 15, color: cor.texto }} onPress={() => router.push(`/anuncio/${o.anuncioId}`)}>{o.titulo}</Text>
        <Text style={{ fontFamily: fonte.forte, fontSize: 12, color: COR_STATUS[o.status] }}>{o.statusNome}</Text>
      </View>
      <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado }}>{papel === 'recebidos' ? `Pedido de ${o.outroNome}` : `Para ${o.outroNome}`} · {o.quando}</Text>
      {(o.origem || o.destino) ? <Text style={{ fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave }}>{o.origem ?? 'Origem a combinar'} → {o.destino ?? 'destino a combinar'}</Text> : null}
      {o.cargaNome ? <Text style={{ fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave }}>Carga: {o.cargaNome}</Text> : null}
      {o.proposta ? <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }}>Proposta: {o.proposta.valor}{o.proposta.mensagem ? ` · "${o.proposta.mensagem}"` : ''}</Text> : null}
      {o.mensagem ? <Text style={{ fontFamily: fonte.normal, fontSize: 14, lineHeight: 20, color: cor.textoSuave }}>"{o.mensagem}"</Text> : null}
      {papel === 'recebidos' && o.status === 'enviado' && (
        <View style={{ gap: 8, marginTop: 4 }}>
          {o.whatsapp
            ? <Botao titulo="Chamar no WhatsApp" aoTocar={() => { Linking.openURL(o.whatsapp); mudar('respondido'); }} />
            : (<>
              <Botao titulo="Aceitar pedido" aoTocar={() => mudar('respondido')} carregando={salvando} />
              <Text style={{ fontFamily: fonte.normal, fontSize: 12, lineHeight: 17, color: cor.textoApagado }}>O WhatsApp de quem pediu é liberado a partir do Plano Básico.</Text>
              <Botao tipo="link" titulo="Ver planos" aoTocar={() => router.push('/planos')} />
            </>)}
          <Botao tipo="link" titulo="Não posso atender" aoTocar={() => mudar('recusado')} carregando={salvando} />
        </View>
      )}
      {papel === 'recebidos' && o.status === 'respondido' && (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          {o.whatsapp ? <View style={{ flex: 1 }}><Botao tipo="contorno" titulo="WhatsApp" aoTocar={() => Linking.openURL(o.whatsapp)} /></View> : null}
          <View style={{ flex: 1 }}><Botao titulo="Negócio fechado" aoTocar={() => mudar('fechado')} carregando={salvando} /></View>
        </View>
      )}
      {papel === 'enviados' && o.status === 'enviado' && <Botao tipo="link" titulo="Cancelar pedido" aoTocar={() => mudar('cancelado')} carregando={salvando} />}
      {papel === 'enviados' && o.status === 'respondido' && <Botao tipo="contorno" titulo="Fechei negócio" aoTocar={() => mudar('fechado')} carregando={salvando} />}
      {papel === 'enviados' && o.podeAvaliar && (
        <Botao titulo="Avaliar quem ofereceu" aoTocar={() => router.push({ pathname: `/avaliar/${o.id}`, params: { titulo: o.titulo, nome: o.outroNome } })} />
      )}
      {papel === 'enviados' && o.notaDada != null && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado }}>Sua avaliação:</Text>
          <Estrelas nota={o.notaDada} />
        </View>
      )}
      <Botao tipo="contorno" titulo="Conversar" aoTocar={conversar} />
      {o.podeAceitarProposta && <Botao titulo={`Aceitar proposta de ${o.proposta.valor}`} aoTocar={aceitar} carregando={salvando} />}
      {o.podeFazerProposta && !propondo && <Botao tipo="contorno" titulo={o.proposta ? 'Mudar a proposta' : 'Enviar proposta'} aoTocar={() => setPropondo(true)} />}
      {propondo && (
        <View style={{ gap: 8 }}>
          <Campo rotulo="Valor da proposta (R$)" keyboardType="numeric" placeholder="Ex.: 1500,00" value={valor} onChangeText={setValor} />
          <Botao titulo="Enviar proposta" aoTocar={enviarProposta} carregando={salvando} desligado={!valorOk} />
          <Botao tipo="link" titulo="Cancelar" aoTocar={() => setPropondo(false)} />
        </View>
      )}
      {erroAcao ? <Mensagem>{erroAcao}</Mensagem> : null}
      {papel === 'recebidos' && (
        <Botao tipo="link" titulo="Denunciar esta pessoa" aoTocar={() => router.push({ pathname: `/denunciar-pessoa/${o.outroId}`, params: { nome: o.outroNome } })} />
      )}
    </View>
  );
}

export default function Pedidos() {
  const insets = useSafeAreaInsets();
  const [papel, setPapel] = useState('enviados');
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  const [atualizando, setAtualizando] = useState(false);

  const carregar = useCallback(async (p = papel) => {
    setErro(null);
    try { setLista(await api(`/orcamentos?papel=${p}`)); } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, [papel]);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  const trocar = (p) => { setPapel(p); setLista(null); carregar(p); };

  return (
    <View style={{ flex: 1, backgroundColor: cor.folha, paddingTop: insets.top + 14 }}>
      <View style={{ paddingHorizontal: 18, gap: 12, marginBottom: 12 }}>
        <Text style={{ fontFamily: fonte.titulo, fontSize: 22, color: cor.texto }} accessibilityRole="header">Pedidos de orçamento</Text>
        <Escolha opcoes={[{ valor: 'enviados', rotulo: 'Que eu pedi' }, { valor: 'recebidos', rotulo: 'Que recebi' }]} valor={papel} aoMudar={trocar} />
        {erro && <Mensagem>{erro}</Mensagem>}
      </View>
      <FlatList
        data={lista ?? []}
        keyExtractor={(o) => String(o.id)}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 18 }}><Pedido o={item} papel={papel} aoMudar={() => carregar()} /></View>}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={async () => { setAtualizando(true); await carregar(); setAtualizando(false); }} tintColor={cor.dourado} colors={[cor.dourado]} />}
        ListEmptyComponent={lista === null ? <ActivityIndicator color={cor.dourado} style={{ marginTop: 24 }} /> : (
          <View style={{ padding: 24, gap: 8, alignItems: 'center' }}>
            <IconeWhatsApp t={28} />
            <Text style={{ fontFamily: fonte.normal, fontSize: 14, color: cor.textoApagado, textAlign: 'center', lineHeight: 21 }}>
              {papel === 'enviados' ? 'Você ainda não pediu orçamento. Abra um anúncio e toque em "Pedir orçamento".' : 'Quando alguém pedir orçamento para um anúncio seu, ele aparece aqui e você é avisado no WhatsApp.'}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: 16, backgroundColor: cor.campo, borderWidth: 1.5, borderColor: cor.borda, gap: 6 },
});
