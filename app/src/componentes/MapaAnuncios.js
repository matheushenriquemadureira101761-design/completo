// Mapa da busca (celular): um pino por anúncio, na cidade dele. Tocar no balão abre o anúncio.
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { cor, raio } from '../tema';

export default function MapaAnuncios({ itens, aoAbrir, altura = 380 }) {
  const mapa = useRef(null);
  const com = itens.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng));
  if (!com.length) return null;
  const ajustar = () => mapa.current?.fitToCoordinates(com.map((a) => ({ latitude: a.lat, longitude: a.lng })), { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: false });
  return (
    <View style={[estilos.caixa, { height: altura }]}>
      <MapView ref={mapa} style={StyleSheet.absoluteFill} initialRegion={{ latitude: com[0].lat, longitude: com[0].lng, latitudeDelta: 3, longitudeDelta: 3 }} onMapReady={ajustar} toolbarEnabled={false}>
        {com.map((a) => (
          <Marker key={a.id} coordinate={{ latitude: a.lat, longitude: a.lng }} title={a.titulo} description={`${a.preco}${a.unidade ? ` ${a.unidade}` : ''} · ${a.cidade}-${a.uf}`} pinColor={cor.dourado} onCalloutPress={() => aoAbrir(a.id)} />
        ))}
      </MapView>
    </View>
  );
}
const estilos = StyleSheet.create({ caixa: { marginHorizontal: 18, borderRadius: raio.cartao, overflow: 'hidden', borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.verdeClaro } });
