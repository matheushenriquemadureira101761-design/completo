// Mapa no navegador: OpenStreetMap (sem chave) mostrando a posição do caminhão, com link para abrir o trajeto completo.
import { View, Text, Linking, Pressable, StyleSheet } from 'react-native';
import { cor, fonte, raio } from '../tema';

export default function MapaTrajeto({ ultima, origem, destino, altura = 260 }) {
  const pontos = [ultima && [ultima.lat, ultima.lng], origem && [origem.lat, origem.lng], destino && [destino.lat, destino.lng]].filter(Boolean);
  if (!pontos.length) return null;
  const lats = pontos.map((p) => p[0]); const lngs = pontos.map((p) => p[1]);
  const folga = 0.25;
  const caixa = [Math.min(...lngs) - folga, Math.min(...lats) - folga, Math.max(...lngs) + folga, Math.max(...lats) + folga].map((n) => n.toFixed(4)).join('%2C');
  const marca = ultima ? `&marker=${ultima.lat}%2C${ultima.lng}` : '';
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${caixa}&layer=mapnik${marca}`;
  const rota = origem && destino ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origem.lat}%2C${origem.lng}%3B${destino.lat}%2C${destino.lng}` : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={[estilos.caixa, { height: altura }]}>
        {/* eslint-disable-next-line react-native/no-raw-text */}
        {/* @ts-ignore: iframe só existe no navegador */}
        <iframe title="Mapa do trajeto da carga" src={src} style={{ border: 0, width: '100%', height: '100%' }} loading="lazy" />
      </View>
      {rota ? <Pressable onPress={() => Linking.openURL(rota)} accessibilityRole="link"><Text style={estilos.link}>Ver o trajeto completo por estrada</Text></Pressable> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderRadius: raio.cartao, overflow: 'hidden', borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.verdeClaro },
  link: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde, textAlign: 'center', padding: 6 },
});
