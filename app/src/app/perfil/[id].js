import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Image, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import Avatar from '../../componentes/Avatar';
import { Botao, Mensagem, Texto } from '../../componentes/ui';
import { CartaoAnuncio, Nota, urlCompleta } from '../../componentes/marketplace';
import { api } from '../../servicos/api';
import { cor, fonte, raio, sombra } from '../../tema';

const iniciais = (n) => String(n ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

/** Perfil de quem oferece: logo, empresa, apresentação, fotos, selo, nota e anúncios. Visitante também vê. */
export default function Perfil() {
  const { id } = useLocalSearchParams();
  const [p, setP] = useState(null);
  const [erro, setErro] = useState(null);
  const [aberta, setAberta] = useState(null);
  useEffect(() => { api(`/perfis/${id}`).then(setP).catch((e) => setErro(e.message)); }, [id]);

  return (
    <Tela compacto titulo={p?.nome ?? 'Perfil'} subtitulo={p ? [p.profissao, `${p.cidade}-${p.uf}`].filter(Boolean).join(' · ') : ' '}>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {!p && !erro && <ActivityIndicator color={cor.dourado} />}
      {p && (<>
        <View style={estilos.cabeca}>
          <Avatar logo={p.logo} iniciais={iniciais(p.nome)} nome={p.nome} tamanho={84} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={estilos.nome}>{p.nome}</Text>
            {p.empresa ? <Text style={estilos.suave}>Responsável: {p.nomePessoa}</Text> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              {p.verificado ? <Text style={estilos.selo}>✓ Identidade confirmada</Text> : null}
              <Nota nota={p.nota} avaliacoes={p.avaliacoes} />
            </View>
          </View>
        </View>

        <View style={estilos.numeros}>
          <View style={estilos.numero}><Text style={estilos.numeroValor}>{p.negociosConcluidos}</Text><Text style={estilos.numeroRotulo}>negócios concluídos</Text></View>
          <View style={estilos.numero}><Text style={estilos.numeroValor}>{p.avaliacoes}</Text><Text style={estilos.numeroRotulo}>avaliações</Text></View>
          <View style={estilos.numero}><Text style={estilos.numeroValor}>{new Date(p.desde).getFullYear()}</Text><Text style={estilos.numeroRotulo}>na AGROVINC desde</Text></View>
        </View>

        {p.sobre ? (<View style={estilos.cartao}><Text style={estilos.titulo}>Sobre</Text><Text style={estilos.texto}>{p.sobre}</Text></View>) : null}

        {p.fotos.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={estilos.titulo}>Fotos</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {p.fotos.map((f) => (
                <Pressable key={f.id} onPress={() => setAberta(aberta === f.id ? null : f.id)} accessibilityRole="imagebutton" accessibilityLabel="Foto do perfil. Toque para ampliar">
                  <Image source={{ uri: urlCompleta(f.url) }} style={{ width: aberta === f.id ? 300 : 150, height: aberta === f.id ? 220 : 110, borderRadius: 14, backgroundColor: cor.verdeClaro }} resizeMode="cover" />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <Text style={estilos.titulo}>{p.anuncios.length ? 'O que oferece' : 'Nenhum anúncio ativo no momento'}</Text>
        {p.anuncios.map((a) => <CartaoAnuncio key={a.id} a={a} />)}
        {!p.verificado && <Texto suave style={{ fontSize: 12 }}>Esta pessoa ainda não confirmou a identidade com documento.</Texto>}
      </>)}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cabeca: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 14, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, ...sombra.suave },
  nome: { fontFamily: fonte.titulo, fontSize: 20, color: cor.texto },
  suave: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  selo: { fontFamily: fonte.forte, fontSize: 12, color: cor.ok, backgroundColor: cor.verdeClaro, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  numeros: { flexDirection: 'row', gap: 8 },
  numero: { flex: 1, padding: 12, borderRadius: 16, backgroundColor: cor.verdeClaro, alignItems: 'center', gap: 2 },
  numeroValor: { fontFamily: fonte.titulo, fontSize: 22, color: cor.dourado },
  numeroRotulo: { fontFamily: fonte.normal, fontSize: 11, color: cor.textoSuave, textAlign: 'center' },
  cartao: { padding: 14, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 6 },
  titulo: { fontFamily: fonte.titulo, fontSize: 17, color: cor.texto },
  texto: { fontFamily: fonte.normal, fontSize: 14, lineHeight: 21, color: cor.textoSuave },
});
