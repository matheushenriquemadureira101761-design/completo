import { Image, Text, View } from 'react-native';
import { API_URL } from '../servicos/api';

const urlCompleta = (url) => (/^https?:\/\//.test(url) ? url : API_URL + url);
import { cor, fonte } from '../tema';

/** Logo ou foto da pessoa/empresa; sem foto, as iniciais num círculo. */
export default function Avatar({ logo, iniciais, tamanho = 48, nome }) {
  const caixa = { width: tamanho, height: tamanho, borderRadius: tamanho / 2, overflow: 'hidden', borderWidth: 1.5, borderColor: cor.ok, backgroundColor: cor.aviso, alignItems: 'center', justifyContent: 'center' };
  if (logo) return <Image source={{ uri: urlCompleta(logo) }} style={caixa} resizeMode="cover" accessibilityLabel={nome ? `Logo de ${nome}` : 'Logo'} />;
  return <View style={caixa} accessibilityLabel={nome ? `Sem logo. ${nome}` : undefined}><Text style={{ fontFamily: fonte.forte, fontSize: tamanho * 0.34, color: cor.ok }}>{iniciais}</Text></View>;
}
