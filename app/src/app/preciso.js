import { useCallback, useState } from 'react';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { View, Text, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Rotulo, Texto } from '../componentes/ui';
import { CampoPeriodo } from '../componentes/Calendario';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { exigirConta } from '../servicos/gate';
import { dataCurta } from '../lib/util';
import { cor, fonte, raio, sombra } from '../tema';

const CATEGORIAS = [['maquinas', 'Máquina'], ['implementos', 'Implemento'], ['servicos', 'Serviço']];
const UNIDADES = [['hectare', 'hectares'], ['hora', 'horas'], ['dia', 'dias'], ['servico', 'serviço']];
const SITUACAO = { aberta: 'Aberto', atendida: 'Atendido', cancelada: 'Cancelado', expirada: 'Venceu' };
const EXEMPLOS = { maquinas: 'Ex.: Colheitadeira para 200 hectares de soja', implementos: 'Ex.: Plantadeira de 13 linhas', servicos: 'Ex.: Pulverização de 80 hectares' };

function Opcao({ ativo, titulo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[estilos.opcao, ativo && estilos.on]}>
      <Text style={{ fontFamily: fonte.media, fontSize: 14, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{titulo}</Text>
    </Pressable>
  );
}

/** "Preciso de...": o produtor conta o que precisa; quem tem a máquina ou o serviço responde com um valor. */
export default function Preciso() {
  const perfil = usePerfil();
  const [lista, setLista] = useState(null);
  const [novo, setNovo] = useState(false);
  const [categoria, setCategoria] = useState('maquinas');
  const [titulo, setTitulo] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [unidade, setUnidade] = useState('hectare');
  const [data, setData] = useState(null);
  const [dataFim, setDataFim] = useState(null);
  const [descricao, setDescricao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(() => {
    api('/demandas/minhas').then((r) => setLista(r.itens ?? [])).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []);
  useFocusEffect(carregar);

  const pronto = titulo.trim().length >= 5 && data;
  async function publicar() {
    if (!(await exigirConta('publicar o que você precisa'))) return;
    setErro(null); setEnviando(true);
    try {
      const q = quantidade.trim() ? Number(quantidade.replace(/\./g, '')) : null;
      await api('/demandas', { metodo: 'POST', corpo: { categoria, titulo: titulo.trim(), descricao: descricao.trim(), ...(q ? { quantidade: q, unidade } : {}), dataDesejada: data, ...(dataFim ? { dataFim } : {}) } });
      setNovo(false); setTitulo(''); setQuantidade(''); setDescricao(''); setData(null); setDataFim(null);
      carregar();
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setEnviando(false); }
  }
  const cancelar = (d) => Alert.alert('Cancelar este pedido?', 'As respostas pendentes serão recusadas.', [
    { text: 'Voltar', style: 'cancel' },
    { text: 'Cancelar pedido', style: 'destructive', onPress: async () => { try { await api(`/demandas/${d.id}/cancelar`, { metodo: 'POST' }); carregar(); } catch (e) { setErro(e.message); } } },
  ]);

  return (
    <Tela compacto titulo="Preciso de..." subtitulo="Conte o que precisa e receba respostas">
      <ExigePerfil lado="precisa" perfil={perfil} sair>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {!novo && <Botao titulo="Publicar o que preciso" aoTocar={() => setNovo(true)} />}
      {novo && (
        <View style={estilos.cartao}>
          <Rotulo>É uma...</Rotulo>
          <View style={estilos.linha}>{CATEGORIAS.map(([v, n]) => <Opcao key={v} ativo={categoria === v} titulo={n} aoTocar={() => setCategoria(v)} />)}</View>
          <Campo rotulo="O que você precisa?" placeholder={EXEMPLOS[categoria]} value={titulo} onChangeText={setTitulo} maxLength={80} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Campo rotulo="Quanto? (opcional)" keyboardType="numeric" placeholder="200" value={quantidade} onChangeText={setQuantidade} /></View>
          </View>
          {quantidade.trim() ? <View style={estilos.linha}>{UNIDADES.map(([v, n]) => <Opcao key={v} ativo={unidade === v} titulo={n} aoTocar={() => setUnidade(v)} />)}</View> : null}
          <CampoPeriodo rotulo="Para quando?" inicio={data} fim={dataFim} aoMudar={({ inicio, fim }) => { setData(inicio); setDataFim(fim); }} vazio="Escolha o dia (ou o período)" maxDias={120} />
          <Campo rotulo="Onde e mais detalhes (opcional)" placeholder="Ex.: fazenda a 20 km da cidade, soja, preciso com operador." multiline maxLength={500} value={descricao} onChangeText={setDescricao} style={{ minHeight: 90, textAlignVertical: 'top' }} />
          <Texto suave style={{ fontSize: 13 }}>Quem tem o que você precisa, por perto, recebe um aviso e responde com um valor. Você escolhe quem fecha.</Texto>
          <Botao titulo="Publicar pedido" aoTocar={publicar} carregando={enviando} desligado={!pronto} />
          <Botao tipo="link" titulo="Cancelar" aoTocar={() => setNovo(false)} />
        </View>
      )}
      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && !novo && <Texto centro>Você ainda não publicou nenhum pedido.</Texto>}
      {lista?.map((d) => (
        <Pressable key={d.id} onPress={() => router.push(`/preciso/${d.id}`)} accessibilityRole="button" style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.9 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[estilos.nome, { flex: 1 }]} numberOfLines={2}>{d.titulo}</Text>
            <Text style={[estilos.situacao, { color: d.situacao === 'aberta' ? cor.ok : cor.textoApagado }]}>{SITUACAO[d.situacao]}</Text>
          </View>
          <Text style={estilos.detalhe}>{d.categoriaNome}{d.quantidadeTexto ? ` · ${d.quantidadeTexto}` : ''} · para {dataCurta(d.dataDesejada)}{d.dataFim ? ` a ${dataCurta(d.dataFim)}` : ''}</Text>
          {d.situacao === 'aberta' ? <Text style={estilos.detalhe}>{d.propostas === 0 ? 'Nenhuma resposta ainda' : d.propostas === 1 ? '1 resposta para ver' : `${d.propostas} respostas para ver`}</Text> : null}
          {d.situacao === 'aberta' ? <Botao tipo="link" titulo="Cancelar pedido" aoTocar={() => cancelar(d)} /> : null}
        </Pressable>
      ))}
      </ExigePerfil>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 10, ...sombra.suave },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  situacao: { fontFamily: fonte.forte, fontSize: 12 },
});
