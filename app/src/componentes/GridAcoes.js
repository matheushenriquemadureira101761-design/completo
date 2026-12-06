import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Icone } from './icones';
import { cor, fonte, raio, modelo } from '../tema';

const CATEGORIAS = [
  { id: 'maquina', titulo: 'Máquinas e implementos', resumo: 'Tratores, colheitadeiras e equipamentos', icone: 'maquinas', tipo: 'Máquina' },
  { id: 'frete', titulo: 'Fretes e transporte', resumo: 'Cargas, caminhões, carretinhas e pranchas', icone: 'fretes', tipo: 'Frete' },
  { id: 'servico', titulo: 'Serviços especializados', resumo: 'Manutenção, operação e assistência', icone: 'servicos', tipo: 'Serviço' },
];

function Acao({ titulo, acao, aoTocar, principal = false }) {
  return (
    <Pressable onPress={() => aoTocar(acao)} accessibilityRole="button"
      style={({ pressed }) => [estilos.acao, principal ? estilos.acaoPrincipal : estilos.acaoSecundaria, pressed && { opacity: 0.78 }]}>
      <Text style={[estilos.acaoTexto, principal ? estilos.acaoTextoPrincipal : estilos.acaoTextoSecundario]}>{titulo}</Text>
    </Pressable>
  );
}

// O modelo vem da escolha da equipe no painel (ver tema.js): 'cartoes' (padrão), 'lista' ou 'blocos'.
// precisa / oferece: o lado da conta. Quem só oferece não vê "Encontrar"; quem só precisa não vê "Anunciar". Os dois lados só para quem tem os dois (plano Pró) ou visitante.
export default function GridAcoes({ aoTocar, precisa = true, oferece = true }) {
  const abrir = (c, verbo) => aoTocar({ verbo, titulo: c.tipo });
  const toqueGeral = precisa ? 'Preciso' : 'Ofereço';
  const doisLados = precisa && oferece;

  if (modelo.grade === 'lista') {
    return (
      <View style={estilos.lista}>
        {CATEGORIAS.map((c, i) => (
          <Pressable key={c.id} onPress={() => abrir(c, toqueGeral)} accessibilityRole="button" accessibilityLabel={`${c.titulo}. ${c.resumo}`}
            style={({ pressed }) => [estilos.linha, i > 0 && estilos.linhaBorda, pressed && { opacity: 0.78 }]}>
            <View style={estilos.icone}><Icone nome={c.icone} cor={cor.verde} t={21} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={estilos.titulo}>{c.titulo}</Text>
              <Text style={estilos.resumo}>{c.resumo}</Text>
            </View>
            {doisLados && <Pressable onPress={() => abrir(c, 'Ofereço')} accessibilityRole="button" accessibilityLabel={`Anunciar ${c.tipo}`} hitSlop={8}>
              <Text style={estilos.linhaAnunciar}>Anunciar</Text>
            </Pressable>}
          </Pressable>
        ))}
      </View>
    );
  }

  if (modelo.grade === 'blocos') {
    return (
      <View style={estilos.blocos}>
        {CATEGORIAS.map((c) => (
          <Pressable key={c.id} onPress={() => abrir(c, toqueGeral)} accessibilityRole="button" accessibilityLabel={`${c.titulo}. ${c.resumo}`}
            style={({ pressed }) => [estilos.bloco, pressed && { opacity: 0.78 }]}>
            <View style={estilos.icone}><Icone nome={c.icone} cor={cor.verde} t={24} /></View>
            <Text style={estilos.titulo}>{c.titulo}</Text>
            <Text style={estilos.resumo}>{c.resumo}</Text>
            {doisLados && <Pressable onPress={() => abrir(c, 'Ofereço')} accessibilityRole="button" accessibilityLabel={`Anunciar ${c.tipo}`} hitSlop={8}>
              <Text style={estilos.linhaAnunciar}>Anunciar</Text>
            </Pressable>}
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View style={estilos.grid}>
      {CATEGORIAS.map((c) => (
        <View key={c.id} style={estilos.cartao}>
          <View style={estilos.info}>
            <View style={estilos.icone}><Icone nome={c.icone} cor={cor.verde} t={21} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={estilos.titulo}>{c.titulo}</Text>
              <Text style={estilos.resumo}>{c.resumo}</Text>
            </View>
          </View>
          <View style={estilos.acoes}>
            {precisa && <Acao titulo="Encontrar" acao={{ verbo: 'Preciso', titulo: c.tipo }} aoTocar={aoTocar} principal />}
            {oferece && <Acao titulo="Anunciar" acao={{ verbo: 'Ofereço', titulo: c.tipo }} aoTocar={aoTocar} principal={!precisa} />}
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  grid: { paddingHorizontal: 18, gap: 10 },
  cartao: { padding: 14, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 13 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icone: { width: 42, height: 42, borderRadius: 12, backgroundColor: cor.verdeClaro, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  resumo: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, marginTop: 3 },
  acoes: { flexDirection: 'row', gap: 8 },
  acao: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  acaoPrincipal: { backgroundColor: cor.dourado },
  acaoSecundaria: { backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda },
  acaoTexto: { fontFamily: fonte.media, fontSize: 13 },
  acaoTextoPrincipal: { color: '#FFFFFF' },
  acaoTextoSecundario: { color: cor.texto },
  // Modelo "lista": linhas simples dentro de um único cartão.
  lista: { marginHorizontal: 18, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  linhaBorda: { borderTopWidth: 1, borderTopColor: cor.borda },
  linhaAnunciar: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde },
  // Modelo "blocos": quadrados grandes, dois por linha.
  blocos: { paddingHorizontal: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  bloco: { flexBasis: '47%', flexGrow: 1, padding: 14, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 8, minHeight: 150 },
});
