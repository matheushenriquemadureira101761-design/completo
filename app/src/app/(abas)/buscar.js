import { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, FlatList, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import MapaAnuncios from '../../componentes/MapaAnuncios';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icone } from '../../componentes/icones';
import { CartaoAnuncio, ChipCategoria, CATEGORIAS } from '../../componentes/marketplace';
import { Mensagem } from '../../componentes/ui';
import BuscaRota from '../../componentes/BuscaRota';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { SEGMENTOS, AJUDA_SEGMENTO, segmentoOuTudo, segmentoParaApi, categoriaDaTela } from '../../servicos/segmentos';
import { guardarUltimaBusca } from '../../servicos/ultimaBusca';
import { cor, fonte, raio } from '../../tema';
import Dica from '../../componentes/Dica';
import { DICAS_BUSCA } from '../../servicos/dicas';

const rotulo = (c) => `${c.nome} - ${c.uf}`;

export default function Buscar() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [texto, setTexto] = useState(String(params?.q || ''));
  const [segmento, setSegmento] = useState(() => segmentoOuTudo(String(params?.segmento || '')));
  const [categoria, setCategoria] = useState(() => categoriaDaTela(params?.categoria));
  const [rota, setRota] = useState(null);
  const [res, setRes] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [modo, setModo] = useState('lista'); // lista | mapa
  const [erro, setErro] = useState(null);
  const pedido = useRef(0);
  const ajuda = AJUDA_SEGMENTO[segmento];

  // A aba já pode estar aberta: se o Início mandar outro módulo, troca o filtro.
  useEffect(() => {
    if (params?.segmento) { setSegmento(segmentoOuTudo(String(params.segmento))); setCategoria(''); }
    if (params?.categoria) { setCategoria(categoriaDaTela(params.categoria)); setSegmento('tudo'); }
  }, [params?.segmento, params?.categoria]);

  useEffect(() => {
    const termo = texto.trim();
    const temRota = categoria === 'fretes' && rota;
    if (termo.length < 2 && !categoria && !temRota && segmento === 'tudo') { setRes(null); return undefined; }
    const n = ++pedido.current;
    const t = setTimeout(async () => {
      setCarregando(true); setErro(null);
      try {
        const parametros = { raio: '600', ...(termo.length >= 2 ? { q: termo } : {}), ...(categoria ? { categoria } : {}) };
        const seg = segmentoParaApi(segmento);
        if (seg) parametros.segmento = seg;
        if (temRota) {
          parametros.origemCidade = rota.origem.nome; parametros.origemUf = rota.origem.uf;
          parametros.destinoCidade = rota.destino.nome; parametros.destinoUf = rota.destino.uf;
          parametros.desvioKm = String(rota.raioKm);
        }
        const r = await api(`/anuncios?${new URLSearchParams(parametros)}`);
        if (n === pedido.current) { setRes(r); guardarUltimaBusca(r?.interpretado ? { origem: r.interpretado.origem, destino: r.interpretado.destino, cargas: r.interpretado.cargas ?? [] } : null); }
      } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { if (n === pedido.current) setCarregando(false); }
    }, 400);
    return () => clearTimeout(t);
  }, [texto, categoria, segmento, rota]);

  const lido = res?.interpretado;

  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo, paddingTop: insets.top + 14 }}>
      <View style={{ paddingHorizontal: 18, gap: 12 }}>
        <Text style={{ fontFamily: fonte.titulo, fontSize: 22, color: cor.texto }} accessibilityRole="header">Encontre o que precisa</Text>
        {DICAS_BUSCA[segmento] ? <Dica id={`busca-${segmento}`} texto={DICAS_BUSCA[segmento]} /> : null}
        <View style={estilos.busca}>
          <Icone nome="buscar" cor={cor.textoApagado} t={18} />
          <TextInput value={texto} onChangeText={setTexto} placeholder={ajuda.placeholder} placeholderTextColor={cor.textoApagado}
            style={{ flex: 1, fontFamily: fonte.normal, fontSize: 15, color: cor.texto, minHeight: 50 }} returnKeyType="search" accessibilityLabel="O que você procura" />
        </View>

        <View style={estilos.segmentos} accessibilityRole="tablist">
          {SEGMENTOS.map((s) => {
            const ativo = s.valor === segmento;
            return (
              <Pressable key={s.valor} onPress={() => setSegmento(s.valor)} accessibilityRole="tab" accessibilityState={{ selected: ativo }}
                style={[estilos.segmento, ativo && estilos.segmentoAtivo]}>
                <Text style={[estilos.segmentoTexto, ativo && { color: '#FFFFFF' }]} numberOfLines={1}>{s.curto}</Text>
              </Pressable>
            );
          })}
        </View>

        {!texto.trim() && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            {ajuda.sugestoes.map((s) => (
              <Pressable key={s} onPress={() => setTexto(s)} accessibilityRole="button" style={estilos.sugestao}>
                <Text style={{ fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave }}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {CATEGORIAS.map((c) => <ChipCategoria key={c.valor} c={c} ativo={c.valor === categoria} aoTocar={() => { setCategoria(c.valor); setRota(null); }} />)}
        </ScrollView>
        {categoria === 'fretes' && <BuscaRota aoBuscar={setRota} />}
        {erro && <Mensagem>{erro}</Mensagem>}

        {lido && (lido.origem || lido.destino) && (
          <View style={estilos.entendi} accessibilityLiveRegion="polite">
            <Icone nome="pin" cor={cor.verde} t={14} />
            <Text style={{ flex: 1, fontFamily: fonte.media, fontSize: 12, color: cor.textoSuave }}>
              {lido.origem ? `De ${rotulo(lido.origem)}` : ''}{lido.origem && lido.destino ? ' · ' : ''}{lido.destino ? `Para ${rotulo(lido.destino)}` : ''}
              {lido.origem?.ambigua ? '  (confira o estado da cidade)' : ''}
            </Text>
          </View>
        )}
        {res && <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado, paddingTop: 2 }}>{res.total === 1 ? '1 anúncio encontrado' : `${res.total} anúncios encontrados`} até {res.raioKm} km</Text>}
        {res?.total > 0 && (
          <View style={estilos.segmentos} accessibilityRole="tablist">
            {[['lista', 'Lista'], ['mapa', 'Mapa']].map(([v, n]) => (
              <Pressable key={v} onPress={() => setModo(v)} accessibilityRole="tab" accessibilityState={{ selected: modo === v }} style={[estilos.segmento, modo === v && estilos.segmentoAtivo]}>
                <Text style={[estilos.segmentoTexto, modo === v && { color: '#FFFFFF' }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <FlatList
        style={{ marginTop: 10 }}
        data={modo === 'mapa' ? [] : (res?.itens ?? [])}
        ListHeaderComponent={modo === 'mapa' && res?.total > 0 ? <MapaAnuncios itens={res.itens} aoAbrir={(id) => router.push(`/anuncio/${id}`)} /> : null}
        keyExtractor={(a) => String(a.id)}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 18 }}><CartaoAnuncio a={item} /></View>}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={modo === 'mapa' && res?.total > 0 ? null : carregando ? <ActivityIndicator color={cor.dourado} style={{ marginTop: 24 }} /> : (
          <Text style={{ fontFamily: fonte.normal, fontSize: 14, color: cor.textoApagado, textAlign: 'center', marginTop: 24, paddingHorizontal: 30, lineHeight: 21 }}>
            {res ? 'Nada encontrado. Tente outra palavra ou escolha outro segmento.' : ajuda.exemplo}
          </Text>
        )}
        ListFooterComponent={res && res.total === 0 && !carregando ? (
          <View style={{ paddingHorizontal: 18, marginTop: 18, gap: 8 }}>
            <Text style={{ fontFamily: fonte.normal, fontSize: 13, lineHeight: 19, color: cor.textoSuave, textAlign: 'center' }}>Não achou o que precisa? Conte o que você precisa e quem tem entra em contato com um valor.</Text>
            <Pressable onPress={() => router.push(res?.interpretado?.categoria === 'fretes' || segmento === 'cargas_gerais' ? '/cargas' : '/preciso')} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 14, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: fonte.forte, fontSize: 14, color: '#FFFFFF' }}>Publicar o que preciso</Text></Pressable>
          </View>
        ) : null}

      />
    </View>
  );
}

const estilos = StyleSheet.create({
  busca: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: cor.campo, borderRadius: raio.campo, paddingHorizontal: 14, borderWidth: 1, borderColor: cor.borda },
  segmentos: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: raio.campo, backgroundColor: cor.verdeClaro },
  segmento: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentoAtivo: { backgroundColor: cor.dourado },
  segmentoTexto: { fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave },
  sugestao: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  entendi: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: raio.campo, backgroundColor: cor.verdeClaro },
});
