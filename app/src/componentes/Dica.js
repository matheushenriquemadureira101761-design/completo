import { useEffect, useState } from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { cor, fonte, raio } from '../tema';

// Dica bem curtinha na primeira vez que a pessoa entra em cada módulo. Um toque em "OK" e ela some para sempre (neste aparelho).
const web = Platform.OS === 'web';
const chave = (id) => `agrovinc_dica_${id}`.replace(/[^A-Za-z0-9._-]/g, '_');
async function jaViu(id) {
  try { return Boolean(web ? globalThis.localStorage?.getItem(chave(id)) : await SecureStore.getItemAsync(chave(id))); } catch { return true; }
}
function marcar(id) { try { if (web) globalThis.localStorage?.setItem(chave(id), '1'); else SecureStore.setItemAsync(chave(id), '1'); } catch { /* ignora */ } }

export default function Dica({ id, texto }) {
  const [mostrar, setMostrar] = useState(false);
  useEffect(() => { let vivo = true; setMostrar(false); if (id && texto) jaViu(id).then((v) => { if (vivo && !v) setMostrar(true); }); return () => { vivo = false; }; }, [id, texto]);
  if (!mostrar) return null;
  return (
    <View style={estilos.caixa} accessibilityLiveRegion="polite">
      <Text style={estilos.texto}>{texto}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Entendi, fechar a dica" onPress={() => { marcar(id); setMostrar(false); }} hitSlop={8} style={estilos.ok}>
        <Text style={estilos.okTexto}>OK</Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: raio.campo ?? 12, backgroundColor: cor.verdeClaro, borderWidth: 1, borderColor: cor.borda },
  texto: { flex: 1, fontFamily: fonte.normal, fontSize: 13, lineHeight: 18, color: cor.textoSuave },
  ok: { minWidth: 48, minHeight: 36, borderRadius: 10, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  okTexto: { fontFamily: fonte.forte, fontSize: 13, color: '#FFFFFF' },
});
