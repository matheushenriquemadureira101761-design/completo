import { useCallback, useEffect, useState } from 'react';
import { View, Text, Linking, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import { Botao, Mensagem, Texto } from '../../componentes/ui';
import MapaTrajeto from '../../componentes/MapaTrajeto';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { cor, fonte, raio } from '../../tema';

const MOTIVOS = {
  nao_compartilha: 'O motorista não autorizou o compartilhamento de localização neste transporte.',
  nao_iniciado: 'O transporte ainda não começou.',
  encerrado: 'O transporte terminou. A localização não é mais mostrada.',
  sem_sinal: 'O motorista ainda não enviou a primeira posição.',
};
const duracao = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);
const quando = (seg) => (seg < 90 ? 'agora há pouco' : seg < 3600 ? `há ${Math.round(seg / 60)} min` : `há ${Math.round(seg / 3600)} h`);

/** Quem contratou acompanha a carga. Precisa do Plano Básico (o servidor confere). */
export default function Acompanhar() {
  const { id } = useLocalSearchParams();
  const [r, setR] = useState(null);
  const [erro, setErro] = useState(null);
  const [semPlano, setSemPlano] = useState(false);

  const carregar = useCallback(async () => {
    try { setR(await api(`/operacoes/${id}/localizacao`)); setErro(null); }
    catch (e) {
      if (e.dados?.codigo === 'plano_gps') setSemPlano(true);
      else if (!(await tratarErroDeAcesso(e))) setErro(e.message);
    }
  }, [id]);
  useEffect(() => { carregar(); const t = setInterval(carregar, 15000); return () => clearInterval(t); }, [carregar]);

  return (
    <Tela compacto titulo="Acompanhar a carga" subtitulo="Localização do motorista">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {semPlano && (
        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>GPS a partir do Plano Básico</Text>
          <Texto suave>Acompanhar a carga pelo GPS do motorista é um benefício do Plano Básico.</Texto>
          <Botao tipo="contorno" titulo="Ver planos" aoTocar={() => router.push('/planos')} />
        </View>
      )}
      {!semPlano && !r && !erro && <ActivityIndicator color={cor.dourado} />}
      {erro && <Mensagem>{erro}</Mensagem>}
      {r && !r.ativa && <Texto centro>{MOTIVOS[r.motivo] ?? 'Sem localização no momento.'}</Texto>}
      {r?.ativa && !r.ultima && (
        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>Transporte iniciado</Text>
          <Texto suave>{MOTIVOS.sem_sinal} Assim que chegar, o caminhão aparece no mapa.</Texto>
          {r.origem || r.destino ? <MapaTrajeto ultima={null} origem={r.origem} destino={r.destino} trajeto={r.trajeto} /> : null}
          {r.trajeto ? <Text style={estilos.km}>{r.trajeto.km} km por estrada · {duracao(r.trajeto.minutos)}</Text> : null}
        </View>
      )}
      {r?.ativa && r.ultima && (
        <View style={estilos.cartao} accessibilityLiveRegion="polite">
          <Text style={estilos.titulo}>{r.desatualizada ? 'Sinal antigo' : 'Em movimento'}</Text>
          <Texto suave>Última posição {quando(r.idadeSegundos)}</Texto>
          {r.desatualizada ? <Mensagem>O motorista está sem sinal há algum tempo. A posição abaixo pode não ser a de agora.</Mensagem> : null}
          <MapaTrajeto ultima={r.ultima} origem={r.origem} destino={r.destino} trajeto={r.trajeto} />
          {r.faltamPorEstradaKm != null
            ? <Text style={estilos.km}>{r.faltamPorEstradaKm} km por estrada até o destino{r.chegadaEmMinutos != null ? ` · ${duracao(r.chegadaEmMinutos)}` : ''}</Text>
            : r.faltamKm != null ? <Text style={estilos.km}>{r.faltamKm} km em linha reta até o destino</Text> : null}
          {r.pertoDoDestino ? <Mensagem tipo="ok">Perto do destino. Quando receber a carga, confirme o recebimento em "Meus negócios".</Mensagem> : null}
          <Botao tipo="contorno" titulo="Abrir no app de mapas" aoTocar={() => Linking.openURL(`https://www.google.com/maps?q=${r.ultima.lat},${r.ultima.lng}`)} />
        </View>
      )}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 16, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 10 },
  titulo: { fontFamily: fonte.forte, fontSize: 17, color: cor.texto },
  km: { fontFamily: fonte.forte, fontSize: 20, color: cor.texto },
});
