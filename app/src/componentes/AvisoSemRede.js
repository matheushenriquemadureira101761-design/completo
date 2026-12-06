import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { estaSemRede, ouvirRede } from '../servicos/offline';
import { fonte } from '../tema';

/** Faixa no topo quando a internet cai: o que já foi visto continua na tela. */
export default function AvisoSemRede() {
  const [sem, setSem] = useState(estaSemRede());
  const insets = useSafeAreaInsets();
  useEffect(() => ouvirRede(setSem), []);
  if (!sem) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, backgroundColor: '#8A5A00', paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 16 }}>
      <Text style={{ fontFamily: fonte.media, fontSize: 12, color: '#FFFFFF', textAlign: 'center' }}>Sem conexão. Mostrando o que você já viu; enviar e conversar voltam quando a internet voltar.</Text>
    </View>
  );
}
