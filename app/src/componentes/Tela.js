import { View, ScrollView, KeyboardAvoidingView, Platform, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { cor, fonte } from '../tema';
import FundoHero from './FundoHero';
import BotaoAjuda from './BotaoAjuda';

/**
 * Estrutura padrão das telas: faixa verde-floresta no topo (marca, título e subtítulo) e o conteúdo claro por baixo.
 * `compacto` deixa a faixa menor, com a marca ao lado do título (telas internas).
 */
export default function Tela({ children, titulo, subtitulo, compacto = false, rodape = null }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={estilos.raiz}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[compacto ? estilos.topoCompacto : estilos.topo, { paddingTop: insets.top + (compacto ? 14 : 26) }]}>
          <FundoHero />
          <BotaoAjuda estilo={{ position: 'absolute', right: 14, top: insets.top + 8 }} />
          <View style={compacto ? estilos.logoPequena : estilos.logo} accessibilityLabel="Logo AGROVINC"><Text style={compacto ? estilos.logoLetraPequena : estilos.logoLetra}>A</Text></View>
          <View style={compacto ? { flex: 1, marginRight: 36 } : { alignItems: 'center' }}>
            <Text style={[estilos.marca, compacto && { fontSize: 20 }]} numberOfLines={2} accessibilityRole="header">{titulo || 'AGROVINC'}</Text>
            {subtitulo !== null && <Text style={[estilos.slogan, !compacto && { textAlign: 'center' }]} numberOfLines={2}>{subtitulo ?? 'Conectando quem faz o Agro acontecer.'}</Text>}
          </View>
        </View>
        <ScrollView style={estilos.folha} contentContainerStyle={[estilos.conteudo, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {rodape}
      </KeyboardAvoidingView>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cor.fundo },
  topo: { alignItems: 'center', paddingHorizontal: 28, paddingBottom: 26, backgroundColor: cor.dourado, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  topoCompacto: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 22, paddingBottom: 22, backgroundColor: cor.dourado, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: 'hidden' },
  logo: { width: 48, height: 48, marginBottom: 12, borderRadius: 14, backgroundColor: cor.ouro, alignItems: 'center', justifyContent: 'center' },
  logoPequena: { width: 40, height: 40, borderRadius: 12, backgroundColor: cor.ouro, alignItems: 'center', justifyContent: 'center' },
  logoLetra: { color: '#2B2209', fontFamily: fonte.tituloForte, fontSize: 26 },
  logoLetraPequena: { color: '#2B2209', fontFamily: fonte.tituloForte, fontSize: 22 },
  marca: { fontFamily: fonte.titulo, fontSize: 24, lineHeight: 28, color: '#FFFFFF', letterSpacing: -0.2 },
  slogan: { fontFamily: fonte.normal, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.78)', marginTop: 3 },
  folha: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { padding: 20, paddingTop: 22, gap: 14 },
});
