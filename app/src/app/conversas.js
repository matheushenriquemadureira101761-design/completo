import { useCallback, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { cor, fonte, raio } from '../tema';

export default function Conversas() {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  useFocusEffect(useCallback(() => {
    api('/conversas').then((r) => setLista(r.itens)).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []));

  return (
    <Tela compacto titulo="Conversas" subtitulo="Fale com quem anuncia ou contrata">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && <Texto centro>Nenhuma conversa ainda. Abra um anúncio e toque em "Conversar".</Texto>}
      {lista?.map((c) => (
        <Pressable key={c.id} onPress={() => router.push(`/chat/${c.id}`)} accessibilityRole="button" accessibilityLabel={`Conversa com ${c.outroNome}${c.naoLidas ? `, ${c.naoLidas} não lidas` : ''}`}
          style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.85 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={estilos.nome} numberOfLines={1}>{c.outroNome}</Text>
            {c.naoLidas > 0 ? <View style={estilos.selo}><Text style={estilos.seloTexto}>{c.naoLidas}</Text></View> : null}
          </View>
          <Text style={estilos.anuncio} numberOfLines={1}>{c.titulo}</Text>
          {c.previa ? <Text style={[estilos.previa, c.naoLidas > 0 && { fontFamily: fonte.forte, color: cor.texto }]} numberOfLines={1}>{c.previa}</Text> : null}
        </Pressable>
      ))}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 3, minHeight: 72 },
  nome: { flex: 1, fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  anuncio: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado },
  previa: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave, marginTop: 2 },
  selo: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center' },
  seloTexto: { fontFamily: fonte.forte, fontSize: 12, color: '#FFFFFF' },
});
