import { useEffect, useRef, useState } from 'react';
import { View, Text, AppState, Alert, Linking, Platform, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import Tela from '../../componentes/Tela';
import { Botao, Mensagem, Texto } from '../../componentes/ui';
import { api } from '../../servicos/api';
import { cor, fonte, raio } from '../../tema';

const A_CADA_MS = 30000;

/**
 * Tela do motorista durante o transporte: envia a localização enquanto estiver aberta.
 * A autorização é pedida na hora e vale só para este transporte. (Compartilhar com o app fechado ainda não existe.)
 */
export default function Transporte() {
  const { id } = useLocalSearchParams();
  const [estado, setEstado] = useState('pedindo'); // pedindo | enviando | sem_permissao | encerrado
  const [ultimo, setUltimo] = useState(null);
  const [erro, setErro] = useState(null);
  const timer = useRef(null);
  const [op, setOp] = useState(null);
  const [entregando, setEntregando] = useState(false);
  useEffect(() => { api('/operacoes').then((r) => setOp(r.itens.find((o) => String(o.id) === String(id)) ?? null)).catch(() => {}); }, [id]);

  // Abre o app de mapas do celular com a rota pronta (navegação curva a curva), sem a pessoa digitar nada.
  function abrirNoMapa() {
    const q = (t) => encodeURIComponent(String(t).replace(/\s+-\s+/, ', '));
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&travelmode=driving${op?.origem ? `&origin=${q(op.origem)}` : ''}&destination=${q(op.destino)}`);
  }
  async function informarEntrega() {
    setEntregando(true);
    try { await api(`/operacoes/${id}/entregar`, { metodo: 'POST' }); router.replace('/meus-negocios'); }
    catch (e) { setErro(e.message); } finally { setEntregando(false); }
  }
  const confirmarEntrega = () => (Platform.OS === 'web' ? informarEntrega() : Alert.alert('Informar a entrega?', 'Quem contratou vai receber um aviso para confirmar o recebimento.', [{ text: 'Ainda não', style: 'cancel' }, { text: 'Informar entrega', onPress: informarEntrega }]));

  async function enviarPonto() {
    try {
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const r = await api(`/operacoes/${id}/localizacao`, { metodo: 'POST', corpo: { lat: p.coords.latitude, lng: p.coords.longitude, precisaoM: p.coords.accuracy } });
      if (!r.ignorado) setUltimo(new Date());
      setErro(null);
    } catch (e) {
      if (e.dados?.codigo === 'gps_inativo') { setEstado('encerrado'); clearInterval(timer.current); }
      else setErro(e.message); // sem internet agora: tenta de novo no próximo ciclo
    }
  }

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!vivo) return;
      if (status !== 'granted') { setEstado('sem_permissao'); return; }
      setEstado('enviando');
      enviarPonto();
      timer.current = setInterval(enviarPonto, A_CADA_MS);
    })();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active' && timer.current) enviarPonto(); });
    return () => { vivo = false; clearInterval(timer.current); sub.remove(); };
  }, [id]);

  return (
    <Tela compacto titulo="Transporte em andamento" subtitulo="Compartilhando sua localização">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {op && (
        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>{op.titulo}</Text>
          <Texto suave>{op.origem && op.destino ? `${op.origem}  →  ${op.destino}` : op.destino ?? 'Rota combinada no pedido'}{op.cargaNome ? ` · ${op.cargaNome}` : ''}</Texto>
          {op.destino ? <Botao tipo="contorno" titulo="Abrir a rota no mapa do celular" aoTocar={abrirNoMapa} /> : null}
        </View>
      )}
      {estado === 'enviando' && (
        <View style={estilos.cartao} accessibilityLiveRegion="polite">
          <View style={estilos.ponto} />
          <Text style={estilos.titulo}>Localização compartilhada</Text>
          <Texto suave>{ultimo ? `Última atualização às ${String(ultimo.getHours()).padStart(2, '0')}:${String(ultimo.getMinutes()).padStart(2, '0')}` : 'Enviando a primeira posição...'}</Texto>
          <Texto suave style={{ fontSize: 13 }}>Mantenha esta tela aberta. Quem contratou acompanha pelo app. Parar no caminho não encerra o transporte.</Texto>
        </View>
      )}
      {estado === 'sem_permissao' && <Mensagem>Sem a permissão de localização não dá para compartilhar. Ative nas configurações do celular e volte aqui.</Mensagem>}
      {estado === 'encerrado' && <Texto centro>O compartilhamento terminou: o transporte foi finalizado ou não foi autorizado.</Texto>}
      {erro && <Mensagem>{erro}</Mensagem>}
      {op?.estado === 'em_andamento' && <Botao titulo="Cheguei: informar a entrega" aoTocar={confirmarEntrega} carregando={entregando} />}
      <Botao tipo="link" titulo="Voltar aos meus negócios" aoTocar={() => router.replace('/meus-negocios')} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 16, borderRadius: raio.cartao, backgroundColor: cor.verdeClaro, gap: 8, borderWidth: 1, borderColor: cor.borda },
  ponto: { width: 12, height: 12, borderRadius: 6, backgroundColor: cor.ok },
  titulo: { fontFamily: fonte.forte, fontSize: 16, color: cor.texto },
});
