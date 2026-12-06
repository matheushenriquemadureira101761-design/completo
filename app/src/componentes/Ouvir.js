import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import * as Speech from 'expo-speech';
import { cor, fonte, raio } from '../tema';

/** Lê o texto em voz alta (português do Brasil). Toque de novo para parar. Ajuda quem tem vista cansada ou lê pouco. */
export default function Ouvir({ texto, rotulo = 'Ouvir' }) {
  const [falando, setFalando] = useState(false);
  useEffect(() => () => { Speech.stop(); }, []);
  function alternar() {
    if (falando) { Speech.stop(); setFalando(false); return; }
    setFalando(true);
    Speech.speak(String(texto), { language: 'pt-BR', rate: 0.95, onDone: () => setFalando(false), onStopped: () => setFalando(false), onError: () => setFalando(false) });
  }
  return (
    <Pressable onPress={alternar} accessibilityRole="button" accessibilityLabel={falando ? 'Parar de ouvir' : `${rotulo} em voz alta`}
      style={{ alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, borderRadius: raio.campo, borderWidth: 1.5, borderColor: cor.dourado, justifyContent: 'center', backgroundColor: falando ? cor.verdeClaro : cor.folha }}>
      <Text style={{ fontFamily: fonte.media, fontSize: 14, color: cor.dourado }}>{falando ? 'Parar' : `🔊 ${rotulo}`}</Text>
    </Pressable>
  );
}
