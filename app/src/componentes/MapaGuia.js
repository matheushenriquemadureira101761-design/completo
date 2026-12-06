// Mapa do Guia (celular): um pino por empresa. Tocar no balão mostra o nome e o tipo.
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { cor, raio } from '../tema';

export default function MapaGuia({ itens, altura = 300 }) {
  const mapa = useRef(null);
  const com = itens.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng));
  if (!com.length) return null;
  const ajustar = () => mapa.current?.fitToCoordinates(com.map((a) => ({ latitude: a.lat, longitude: a.lng })), { edgePadding: { top: 50, right: 50, bottom: 50, left: 50 }, animated: false });
  return (
    <View style={[estilos.caixa, { height: altura }]}>
      <MapView ref={mapa} key={com.length} style={StyleSheet.absoluteFill} initialRegion={{ latitude: com[0].lat, longitude: com[0].lng, latitudeDelta: 3, longitudeDelta: 3 }} onMapReady={ajustar} toolbarEnabled={false}>
        {com.map((a) => <Marker key={a.id} coordinate={{ latitude: a.lat, longitude: a.lng }} title={a.nome} description={`${a.tipoNome} · ${a.cidade}-${a.uf}`} pinColor={cor.dourado} />)}
      </MapView>
    </View>
  );
}
const estilos = StyleSheet.create({ caixa: { borderRadius: raio.cartao, overflow: 'hidden', borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.verdeClaro } });
