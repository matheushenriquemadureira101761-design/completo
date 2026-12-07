import { useCallback, useState } from 'react';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { View, Text, Pressable, ScrollView, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Rotulo, Texto } from '../componentes/ui';
import { CampoCidade } from '../componentes/BuscaRota';
import { CampoData, hojeLocal, somarDiasTexto } from '../componentes/Calendario';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { exigirConta } from '../servicos/gate';
import { dataCurta } from '../lib/util';
import { cor, fonte, raio } from '../tema';

const DESVIOS = [25, 50, 100, 200];
const LEVA = [['cargas_gerais', 'Cargas Gerais'], ['agronegocio', 'Agronegócio'], ['ambos', 'Os dois']];

function Opcao({ ativo, titulo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[estilos.opcao, ativo && estilos.on]}>
      <Text style={{ fontFamily: fonte.media, fontSize: 13, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{titulo}</Text>
    </Pressable>
  );
}

/** Na Estrada: publicar a rota em poucos toques e ver as cargas que combinam com o retorno. */
export default function Estrada() {
  const perfil = usePerfil();
  const [veiculos, setVeiculos] = useState(null);
  const [rotas, setRotas] = useState(null);
  const [veiculoId, setVeiculoId] = useState(null); // opcional
  const [leva, setLeva] = useState(null);
  const [origem, setOrigem] = useState(null);
  const [destino, setDestino] = useState(null);
  const [buscaOrigem, setBuscaOrigem] = useState('');
  const [buscaDestino, setBuscaDestino] = useState('');
  const [saida, setSaida] = useState(null);
  const [desvio, setDesvio] = useState(50);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const [v, r] = await Promise.all([api('/veiculos'), api('/estrada/minhas')]);
      const ativos = (v.itens ?? []).filter((x) => x.status === 'ativo');
      setVeiculos(ativos); setRotas(r.itens ?? []);
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  const [alertas, setAlertas] = useState([]);
  const [cidadeAlerta, setCidadeAlerta] = useState(null);
  const [buscaAlerta, setBuscaAlerta] = useState('');
  const [raioAlerta, setRaioAlerta] = useState(100);
  useFocusEffect(useCallback(() => { api('/estrada/alertas').then((r) => setAlertas(r.itens ?? [])).catch(() => {}); }, []));
  const [automatico, setAutomatico] = useState(null);
  useFocusEffect(useCallback(() => { api('/estrada/avisos').then(setAutomatico).catch(() => {}); }, []));
  async function mudarAutomatico(receber) { try { setAutomatico(await api('/estrada/avisos', { metodo: 'POST', corpo: { receber } })); } catch (e) { setErro(e.message); } }
  async function criarAlerta() {
    if (!(await exigirConta('criar um alerta'))) return;
    try { const r = await api('/estrada/alertas', { metodo: 'POST', corpo: { cidade: cidadeAlerta.nome, uf: cidadeAlerta.uf, raioKm: raioAlerta } }); setAlertas(r.itens ?? []); setCidadeAlerta(null); setBuscaAlerta(''); }
    catch (e) { setErro(e.message); }
  }
  async function apagarAlerta(id) { try { await api(`/estrada/alertas/${id}`, { metodo: 'DELETE' }); setAlertas((l) => l.filter((a) => a.id !== id)); } catch (e) { setErro(e.message); } }

  const pronto = leva && origem && destino && saida;
  async function publicar() {
    if (!(await exigirConta('publicar uma rota'))) return;
    setErro(null); setEnviando(true);
    try {
      await api('/estrada', { metodo: 'POST', corpo: { ...(veiculoId ? { veiculoId } : {}), segmentos: leva, origemCidade: origem.nome, origemUf: origem.uf, destinoCidade: destino.nome, destinoUf: destino.uf, saida, desvioKm: desvio } });
      setOrigem(null); setDestino(null); setBuscaOrigem(''); setBuscaDestino(''); setSaida(null); setLeva(null); setVeiculoId(null);
      await carregar();
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setEnviando(false); }
  }
  const cancelar = (r) => Alert.alert('Cancelar a rota?', `${r.origem} → ${r.destino}, saída em ${dataCurta(r.saida)}.`, [
    { text: 'Voltar', style: 'cancel' },
    { text: 'Cancelar rota', style: 'destructive', onPress: async () => { try { await api(`/estrada/${r.id}/cancelar`, { metodo: 'POST' }); carregar(); } catch (e) { setErro(e.message); } } },
  ]);

  return (
    <Tela compacto titulo="Na Estrada" subtitulo={perfil.carregado && !perfil.oferece ? "Receba aviso quando passar um motorista" : "Publique sua rota e ache carga para o retorno"}>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      <ExigePerfil lado="oferece" perfil={perfil}>
      {veiculos === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {veiculos === null && erro ? null : (<>
        <CampoCidade rotulo="De onde sai?" cidade={origem} aoDefinir={setOrigem} texto={buscaOrigem} aoDigitar={setBuscaOrigem} />
        <CampoCidade rotulo="Para onde vai?" cidade={destino} aoDefinir={setDestino} texto={buscaDestino} aoDigitar={setBuscaDestino} />
        <View style={{ gap: 8 }}>
          <Rotulo>O que você leva?</Rotulo>
          <View style={estilos.linha}>{LEVA.map(([v, n]) => <Opcao key={v} ativo={leva === v} titulo={n} aoTocar={() => setLeva(v)} />)}</View>
        </View>
        {veiculos?.length > 0 && (
          <View style={{ gap: 8 }}>
            <Rotulo>Com qual veículo? (se quiser)</Rotulo>
            <View style={estilos.linha}>
              <Opcao ativo={!veiculoId} titulo="Sem veículo" aoTocar={() => setVeiculoId(null)} />
              {veiculos.map((v) => <Opcao key={v.id} ativo={veiculoId === v.id} titulo={v.marcaModelo} aoTocar={() => setVeiculoId(v.id)} />)}
            </View>
          </View>
        )}
        <CampoData rotulo="Quando sai?" valor={saida} aoMudar={setSaida} max={somarDiasTexto(hojeLocal(), 30)} vazio="Escolha o dia da saída"
          ajuda="Você pode publicar com até 30 dias de antecedência." />
        <View style={{ gap: 8 }}>
          <Rotulo>Quanto aceita desviar para pegar carga?</Rotulo>
          <View style={estilos.linha}>{DESVIOS.map((d) => <Opcao key={d} ativo={desvio === d} titulo={`${d} km`} aoTocar={() => setDesvio(d)} />)}</View>
        </View>
        <Texto suave style={{ fontSize: 13 }}>Só a cidade e a data aparecem para os outros. Sua localização nunca é mostrada. A rota some sozinha depois da data de saída.</Texto>
        {erro && <Mensagem>{erro}</Mensagem>}
        <Botao titulo="Publicar rota" aoTocar={publicar} carregando={enviando} desligado={!pronto} />
      </>)}
      </ExigePerfil>

      <ExigePerfil lado="precisa" perfil={perfil}>
      <Text style={estilos.secao}>Avise-me quando passar motorista</Text>
      <View style={estilos.cartao}>
        {typeof automatico?.receber === 'boolean' && (
          <View style={{ gap: 6 }}>
            <Text style={estilos.nome}>{automatico.receber ? `Você já é avisado${automatico.cidade ? ` sobre ${automatico.cidade}` : ''}` : 'Avisos da sua cidade desligados'}</Text>
            <Texto suave style={{ fontSize: 13 }}>{automatico.receber ? `Quando um motorista publicar uma rota que passa a até ${automatico.raioKm} km da sua cidade, você recebe um aviso, mesmo com o app fechado. Não precisa configurar nada.` : 'Você não recebe avisos de motoristas que passam perto da sua cidade.'}</Texto>
            <Botao tipo="link" titulo={automatico.receber ? 'Parar esses avisos' : 'Voltar a receber'} aoTocar={() => mudarAutomatico(!automatico.receber)} />
          </View>
        )}
        <Texto suave style={{ fontSize: 13 }}>Quer ser avisado também sobre outra cidade? Adicione abaixo.</Texto>
        {alertas.map((a) => (
          <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[estilos.nome, { flex: 1 }]}>{a.cidade} · {a.raioKm} km</Text>
            <Pressable onPress={() => apagarAlerta(a.id)} accessibilityRole="button" accessibilityLabel={`Apagar alerta de ${a.cidade}`} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ fontFamily: fonte.forte, fontSize: 13, color: cor.erro }}>Apagar</Text></Pressable>
          </View>
        ))}
        <CampoCidade rotulo="Cidade do alerta" cidade={cidadeAlerta} aoDefinir={setCidadeAlerta} texto={buscaAlerta} aoDigitar={setBuscaAlerta} />
        <View style={estilos.linha}>{[50, 100, 200].map((k) => <Opcao key={k} ativo={raioAlerta === k} titulo={`${k} km`} aoTocar={() => setRaioAlerta(k)} />)}</View>
        <Botao tipo="contorno" titulo="Criar alerta" aoTocar={criarAlerta} desligado={!cidadeAlerta} />
      </View>
      </ExigePerfil>

      {rotas?.length > 0 && <Text style={estilos.secao}>Minhas rotas</Text>}
      {rotas?.map((r) => (
        <View key={r.id} style={estilos.cartao}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={[estilos.nome, { flex: 1 }]}>{r.origem} → {r.destino}</Text>
            <Text style={[estilos.situacao, { color: r.situacao === 'ativa' ? cor.ok : cor.textoApagado }]}>{r.situacao === 'ativa' ? 'No ar' : r.situacao === 'expirada' ? 'Expirou' : 'Cancelada'}</Text>
          </View>
          <Text style={estilos.detalhe}>Saída em {dataCurta(r.saida)} · aceita desviar {r.desvioKm} km{r.veiculo ? ` · ${r.veiculo.marcaModelo}` : ''}</Text>
          {r.situacao === 'ativa' && (<>
            <Botao titulo="Ver cargas para esta rota" aoTocar={() => router.push(`/retorno/${r.id}`)} />
            <Botao tipo="link" titulo="Cancelar rota" aoTocar={() => cancelar(r)} />
          </>)}
        </View>
      ))}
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
