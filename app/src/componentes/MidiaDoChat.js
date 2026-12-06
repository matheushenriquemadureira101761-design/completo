import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View, Modal } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { API_URL } from '../servicos/api';
import { obterToken } from '../servicos/sessao';
import { cor, fonte } from '../tema';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Fonte do arquivo: o servidor só entrega aos dois da conversa, então vai com o token. */
function useFonte(conversaId, mensagemId) {
  const [f, setF] = useState(null);
  useEffect(() => { obterToken().then((t) => setF({ uri: `${API_URL}/conversas/${conversaId}/mensagens/${mensagemId}/arquivo`, headers: t ? { Authorization: `Bearer ${t}` } : {} })); }, [conversaId, mensagemId]);
  return f;
}

export function FotoDoChat({ conversaId, mensagemId }) {
  const f = useFonte(conversaId, mensagemId);
  const [grande, setGrande] = useState(false);
  if (!f) return <View style={{ width: 220, height: 160, borderRadius: 12, backgroundColor: cor.verdeClaro }} />;
  return (
    <>
      <Pressable onPress={() => setGrande(true)} accessibilityRole="imagebutton" accessibilityLabel="Foto enviada na conversa. Toque para ampliar">
        <Image source={f} style={{ width: 220, height: 160, borderRadius: 12, backgroundColor: cor.verdeClaro }} resizeMode="cover" />
      </Pressable>
      <Modal visible={grande} transparent animationType="fade" onRequestClose={() => setGrande(false)}>
        <Pressable onPress={() => setGrande(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} accessibilityLabel="Fechar foto" accessibilityRole="button">
          <Image source={f} style={{ width: '100%', height: '80%' }} resizeMode="contain" />
        </Pressable>
      </Modal>
    </>
  );
}

export function VozDoChat({ conversaId, mensagemId, duracaoSeg, minha }) {
  const f = useFonte(conversaId, mensagemId);
  const [tocando, setTocando] = useState(false);
  const [player, setPlayer] = useState(null);
  useEffect(() => () => { try { player?.remove(); } catch { /* já liberado */ } }, [player]);
  async function alternar() {
    if (!f) return;
    if (tocando && player) { player.pause(); setTocando(false); return; }
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    let p = player;
    if (!p) {
      p = createAudioPlayer({ uri: f.uri, headers: f.headers });
      p.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish) { setTocando(false); p.seekTo(0); } });
      setPlayer(p);
    }
    p.play(); setTocando(true);
  }
  const texto = minha ? '#FFFFFF' : cor.texto;
  return (
    <Pressable onPress={alternar} accessibilityRole="button" accessibilityLabel={`${tocando ? 'Pausar' : 'Ouvir'} mensagem de voz de ${mmss(duracaoSeg ?? 0)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, minWidth: 150 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: minha ? 'rgba(255,255,255,0.22)' : cor.verdeClaro, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 16, color: texto }}>{tocando ? '❚❚' : '▶'}</Text>
      </View>
      <Text style={{ fontFamily: fonte.media, fontSize: 14, color: texto }}>Voz · {mmss(duracaoSeg ?? 0)}</Text>
    </Pressable>
  );
}
