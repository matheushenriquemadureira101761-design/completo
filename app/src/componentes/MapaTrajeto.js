// Mapa real do transporte (celular): trajeto POR ESTRADA, posição do caminhão, origem e destino.
// No navegador, veja MapaTrajeto.web.js. Sem rota por estrada (serviço fora do ar), desenha a linha reta.
import { useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { cor, raio } from '../tema';

export default function MapaTrajeto({ ultima, origem, destino, trajeto, altura = 260 }) {
  const mapa = useRef(null);
  const linha = useMemo(() => (trajeto?.pontos?.length
    ? trajeto.pontos.map(([latitude, longitude]) => ({ latitude, longitude }))
    : [origem, destino].filter(Boolean).map((p) => ({ latitude: p.lat, longitude: p.lng }))), [trajeto, origem, destino]);

  // Enquadra tudo (origem, destino e caminhão) sempre que algo muda.
  useEffect(() => {
    const pontos = [...linha, ...(ultima ? [{ latitude: ultima.lat, longitude: ultima.lng }] : [])];
    if (pontos.length && mapa.current) mapa.current.fitToCoordinates(pontos, { edgePadding: { top: 40, right: 40, bottom: 40, left: 40 }, animated: true });
  }, [linha, ultima]);

  const inicial = ultima ? { latitude: ultima.lat, longitude: ultima.lng } : linha[0] ?? { latitude: -14.2, longitude: -52 };
  return (
    <View style={[estilos.caixa, { height: altura }]} accessibilityLabel="Mapa do trajeto da carga">
      <MapView ref={mapa} style={StyleSheet.absoluteFill} initialRegion={{ ...inicial, latitudeDelta: 2, longitudeDelta: 2 }} toolbarEnabled={false}>
        {linha.length > 1 && <Polyline coordinates={linha} strokeColor={cor.dourado} strokeWidth={5} />}
        {origem && <Marker coordinate={{ latitude: origem.lat, longitude: origem.lng }} title="Origem" description={origem.nome} pinColor="green" />}
        {destino && <Marker coordinate={{ latitude: destino.lat, longitude: destino.lng }} title="Destino" description={destino.nome} pinColor="red" />}
        {ultima && <Marker coordinate={{ latitude: ultima.lat, longitude: ultima.lng }} title="Caminhão" pinColor="blue" />}
      </MapView>
    </View>
  );
}

const estilos = StyleSheet.create({ caixa: { borderRadius: raio.cartao, overflow: 'hidden', borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.verdeClaro } });
