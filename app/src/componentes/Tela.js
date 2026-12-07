import { View, Image, ScrollView, KeyboardAvoidingView, Platform, Text, Pressable, StyleSheet } from 'react-native';
import { router, usePathname } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { cor, fonte } from '../tema';
import FundoHero from './FundoHero';
import BotaoAjuda from './BotaoAjuda';
import Dica from './Dica';
import { usePerfil } from './ExigePerfil';
import { DICAS } from '../servicos/dicas';
import { definirTela } from '../servicos/relato';

// Telas "raiz" (abas e entrada): ali não há para onde voltar. Em todas as outras, a seta de voltar aparece sempre, grande e no mesmo lugar.
const SEM_SETA = ['/', '/inicio', '/buscar', '/anunciar', '/pedidos', '/conta', '/calculadora', '/boas-vindas'];
// Só o Início e as telas de entrada têm a faixa verde grande. Dentro dos módulos o cabeçalho é leve (seta, título e ajuda).
const COM_FAIXA_VERDE = ['/entrada', '/entrar', '/codigo', '/cadastro-feito', '/escolher-cidade', '/conta-suspensa', '/assinatura-ativa'];
function voltar() { if (router.canGoBack()) router.back(); else router.replace('/inicio'); }

/**
 * Estrutura padrão das telas: faixa verde-floresta no topo (marca, título e subtítulo) e o conteúdo claro por baixo.
 * `compacto` deixa a faixa menor, com a marca ao lado do título (telas internas).
 */
export default function Tela({ children, titulo, subtitulo, compacto = false, rodape = null }) {
  const insets = useSafeAreaInsets();
  const caminho = usePathname();
  definirTela(caminho);
  const seta = !SEM_SETA.includes(caminho);
  const perfil = usePerfil();
  const d = DICAS[caminho];
  const dica = typeof d === 'string' ? d : d ? (perfil.oferece ? d.oferece : d.precisa) : null;
  const leve = !COM_FAIXA_VERDE.includes(caminho);
  const corpo = (<>{dica ? <Dica id={caminho + (typeof d === 'string' ? '' : perfil.oferece ? '-o' : '-p')} texto={dica} /> : null}{children}</>);
  if (leve) {
    return (
      <View style={estilos.raiz}>
        <StatusBar style="dark" />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[estilos.topoLeve, { paddingTop: insets.top + 10 }]}>
            {seta && (
              <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={8} style={estilos.setaLeve}>
                <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#1F2328" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 18l-6-6 6-6" /></Svg>
              </Pressable>
            )}
            <View style={{ flex: 1 }}>
              <Text style={estilos.tituloLeve} numberOfLines={2} accessibilityRole="header">{titulo || 'AGROVINC'}</Text>
              {subtitulo ? <Text style={estilos.subLeve} numberOfLines={2}>{subtitulo}</Text> : null}
            </View>
            <BotaoAjuda estilo={estilos.ajudaLeve} />
          </View>
          <ScrollView style={estilos.folha} contentContainerStyle={[estilos.conteudo, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
            {corpo}
          </ScrollView>
          {rodape}
        </KeyboardAvoidingView>
      </View>
    );
  }
  return (
    <View style={estilos.raiz}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[compacto ? estilos.topoCompacto : estilos.topo, { paddingTop: insets.top + (compacto ? 14 : 26) }]}>
          <FundoHero />
          <BotaoAjuda estilo={{ position: 'absolute', right: 14, top: insets.top + 8 }} />
          {seta && (
            <Pressable onPress={voltar} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={8} style={[estilos.seta, !compacto && { position: 'absolute', left: 14, top: insets.top + 8 }]}>
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke="#1F2328" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 18l-6-6 6-6" /></Svg>
            </Pressable>
          )}
          <Image source={require('../../assets/logo-sem-frase.png')} resizeMode="contain" accessibilityLabel="Logo AGROVINC" style={compacto ? { width: 64, height: 41 } : { width: 130, height: 84, marginBottom: 8 }} />
          <View style={compacto ? { flex: 1, marginRight: 44 } : { alignItems: 'center' }}>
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
  topoLeve: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: cor.folha, borderBottomWidth: 1, borderBottomColor: cor.borda },
  setaLeve: { width: 44, height: 44, borderRadius: 22, backgroundColor: cor.verdeClaro, alignItems: 'center', justifyContent: 'center' },
  tituloLeve: { fontFamily: fonte.titulo, fontSize: 21, lineHeight: 26, color: cor.texto },
  subLeve: { fontFamily: fonte.normal, fontSize: 13, lineHeight: 18, color: cor.textoSuave, marginTop: 1 },
  ajudaLeve: { backgroundColor: cor.verdeClaro },
  seta: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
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
