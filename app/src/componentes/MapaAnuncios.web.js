// Mapa da busca (navegador): OpenStreetMap com Leaflet dentro de um quadro isolado. Os textos entram como texto puro (sem HTML).
import { StyleSheet, View } from 'react-native';
import { cor, raio } from '../tema';

export default function MapaAnuncios({ itens, altura = 380 }) {
  const com = itens.filter((a) => Number.isFinite(a.lat) && Number.isFinite(a.lng)).map((a) => ({ id: a.id, lat: a.lat, lng: a.lng, t: `${a.titulo} - ${a.preco}${a.unidade ? ` ${a.unidade}` : ''} - ${a.cidade}-${a.uf}` }));
  if (!com.length) return null;
  const dados = JSON.stringify(com).replace(/</g, '\u003c');
  const doc = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#m{height:100%;margin:0}</style><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
var d=${dados};var m=L.map('m');L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap'}).addTo(m);
var b=[];d.forEach(function(a){var p=L.marker([a.lat,a.lng]).addTo(m);var e=document.createElement('div');e.textContent=a.t;p.bindPopup(e);b.push([a.lat,a.lng]);});
m.fitBounds(b,{padding:[40,40],maxZoom:11});</script>`;
  return (
    <View style={[estilos.caixa, { height: altura }]}>
      {/* @ts-ignore: iframe só existe no navegador */}
      <iframe title="Mapa dos anúncios" srcDoc={doc} sandbox="allow-scripts" style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}
const estilos = StyleSheet.create({ caixa: { marginHorizontal: 18, borderRadius: raio.cartao, overflow: 'hidden', borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.verdeClaro } });
