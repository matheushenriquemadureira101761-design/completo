import { useCallback, useState } from 'react';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Rotulo, Texto } from '../componentes/ui';
import { CampoCidade } from '../componentes/BuscaRota';
import { CampoPeriodo } from '../componentes/Calendario';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { exigirConta } from '../servicos/gate';
import { CARGAS } from '../lib/veiculos';
import { dataCurta } from '../lib/util';
import { cor, fonte, raio } from '../tema';

const SITUACAO = { aberta: 'Aberta', atendida: 'Atendida', cancelada: 'Cancelada', expirada: 'Expirou' };
const STATUS_OFERTA = { enviada: 'Aguardando resposta', aceita: 'Aceita', recusada: 'Recusada', cancelada: 'Cancelada' };

function Opcao({ ativo, titulo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[estilos.opcao, ativo && estilos.on]}>
      <Text style={{ fontFamily: fonte.media, fontSize: 13, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{titulo}</Text>
    </Pressable>
  );
}

/** Cargas abertas: quem precisa de transporte publica e os motoristas na estrada fazem ofertas. */
export default function Cargas() {
  const perfil = usePerfil();
  const [lista, setLista] = useState(null);
  const [ofertas, setOfertas] = useState([]);
  const [novo, setNovo] = useState(false);
  const [carga, setCarga] = useState(null);
  const [peso, setPeso] = useState('');
  const [origem, setOrigem] = useState(null);
  const [destino, setDestino] = useState(null);
  const [buscaOrigem, setBuscaOrigem] = useState('');
  const [buscaDestino, setBuscaDestino] = useState('');
  const [data, setData] = useState(null);
  const [dataFim, setDataFim] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([api('/cargas/minhas'), api('/cargas/ofertas')]);
      setLista(c.itens ?? []); setOfertas(o.itens ?? []);
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const pronto = carga && origem && destino && data;
  async function publicar() {
    if (!(await exigirConta('publicar uma carga'))) return;
    setErro(null); setEnviando(true);
    try {
      const pesoKg = peso.trim() ? Number(peso.replace(/\./g, '')) : null;
      await api('/cargas', { metodo: 'POST', corpo: { carga, pesoKg, origemCidade: origem.nome, origemUf: origem.uf, destinoCidade: destino.nome, destinoUf: destino.uf, dataDesejada: data, ...(dataFim ? { dataFim } : {}) } });
      setNovo(false); setCarga(null); setPeso(''); setOrigem(null); setDestino(null); setBuscaOrigem(''); setBuscaDestino(''); setData(null); setDataFim(null);
      await carregar();
    } catch (e) {
      if (!(await tratarErroDeAcesso(e))) setErro(e.message);
    } finally { setEnviando(false); }
  }

  return (
    <Tela compacto titulo="Minhas cargas" subtitulo="Publique o que precisa levar e receba ofertas">
      <ExigePerfil lado="precisa" perfil={perfil} sair>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {!novo && <Botao titulo="Publicar uma carga" aoTocar={() => setNovo(true)} />}
      {novo && (
        <View style={estilos.cartao}>
          <Rotulo>O que vai ser levado?</Rotulo>
          <View style={estilos.linha}>{Object.entries(CARGAS).map(([id, c]) => <Opcao key={id} ativo={carga === id} titulo={c.nome} aoTocar={() => setCarga(id)} />)}</View>
          <Campo rotulo="Peso aproximado em kg (opcional)" keyboardType="numeric" placeholder="Ex.: 20000" value={peso} onChangeText={setPeso} />
          <CampoCidade rotulo="De onde sai?" cidade={origem} aoDefinir={setOrigem} texto={buscaOrigem} aoDigitar={setBuscaOrigem} />
          <CampoCidade rotulo="Para onde vai?" cidade={destino} aoDefinir={setDestino} texto={buscaDestino} aoDigitar={setBuscaDestino} />
          <CampoPeriodo rotulo="Para quando?" inicio={data} fim={dataFim} aoMudar={({ inicio, fim }) => { setData(inicio); setDataFim(fim); }} vazio="Escolha o dia (ou o período)"
            ajuda="Se a carga pode sair em qualquer dia de um período, escolha o primeiro e o último dia." />
          <Texto suave style={{ fontSize: 13 }}>Motoristas que passam por esse trecho, com veículo que aceita a carga, veem o seu pedido e fazem ofertas. Você decide quem leva.</Texto>
          <Botao titulo="Publicar carga" aoTocar={publicar} carregando={enviando} desligado={!pronto} />
          <Botao tipo="link" titulo="Cancelar" aoTocar={() => setNovo(false)} />
        </View>
      )}

      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && !novo && <Texto centro>Você ainda não publicou nenhuma carga.</Texto>}
      {lista?.map((c) => (
        <Pressable key={c.id} onPress={() => router.push(`/carga/${c.id}`)} accessibilityRole="button" style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.85 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[estilos.nome, { flex: 1 }]}>{c.cargaNome}{c.pesoKg ? ` · ${c.pesoKg.toLocaleString('pt-BR')} kg` : ''}</Text>
            <Text style={[estilos.situacao, { color: c.situacao === 'aberta' ? cor.ok : cor.textoApagado }]}>{SITUACAO[c.situacao]}</Text>
          </View>
          <Text style={estilos.detalhe}>{c.origem} → {c.destino} · {dataCurta(c.dataDesejada)}{c.dataFim ? ` a ${dataCurta(c.dataFim)}` : ''}</Text>
          {c.situacao === 'aberta' ? <Text style={estilos.detalhe}>{c.interesses === 0 ? 'Nenhuma oferta ainda' : c.interesses === 1 ? '1 oferta para ver' : `${c.interesses} ofertas para ver`}</Text> : null}
        </Pressable>
      ))}

      {ofertas.length > 0 && <Text style={estilos.secao}>Ofertas que eu fiz</Text>}
      {ofertas.map((o) => (
        <View key={o.id} style={estilos.cartao}>
          <Text style={estilos.nome}>{o.cargaNome} · {o.valor}</Text>
          <Text style={estilos.detalhe}>{o.origem} → {o.destino} · {dataCurta(o.dataDesejada)}</Text>
          <Text style={[estilos.situacao, { color: o.status === 'aceita' ? cor.ok : cor.textoSuave }]}>{STATUS_OFERTA[o.status]}</Text>
        </View>
      ))}
      </ExigePerfil>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 8 },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  situacao: { fontFamily: fonte.forte, fontSize: 12 },
  secao: { fontFamily: fonte.titulo, fontSize: 17, color: cor.texto, marginTop: 6 },
});
