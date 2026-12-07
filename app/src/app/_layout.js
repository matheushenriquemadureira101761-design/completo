import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_700Bold } from '@expo-google-fonts/inter';
import { Archivo_600SemiBold, Archivo_700Bold } from '@expo-google-fonts/archivo';
import { WorkSans_400Regular, WorkSans_500Medium, WorkSans_600SemiBold, WorkSans_700Bold } from '@expo-google-fonts/work-sans';
import { cor } from '../tema';
import '../servicos/notificacoes';
import { View, Text, Pressable } from 'react-native';
import AvisoSemRede from '../componentes/AvisoSemRede';
import { enviarRelato, guardarUltimoErro, NUMERO_DO_APP } from '../servicos/relato';
import Ajudante from '../componentes/Ajudante';

// A abertura nativa (símbolo sobre fundo escuro) fica até a foto da abertura carregar (ver app/index.js).
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 350, fade: true });

// Tela travou (erro inesperado no próprio app): em vez de tela branca, mostra o número do erro e deixa a pessoa avisar a equipe.
export function ErrorBoundary({ error, retry }) {
  const [estado, setEstado] = useState('parado');
  const numero = NUMERO_DO_APP.tela_travou;
  async function avisar() {
    setEstado('enviando');
    try { await enviarRelato({ erro: { numero, codigo: 'tela_travou', mensagem: String(error?.message ?? 'Tela travou').slice(0, 280) } }); setEstado('enviado'); } catch { setEstado('falhou'); }
  }
  guardarUltimoErro({ numero, codigo: 'tela_travou', mensagem: String(error?.message ?? 'Tela travou').slice(0, 280) });
  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
      <Text style={{ fontSize: 22, color: cor.texto, textAlign: 'center', fontWeight: '700' }}>Algo deu errado nesta tela</Text>
      <Text style={{ fontSize: 15, color: cor.textoSuave, textAlign: 'center', lineHeight: 22 }}>{`Isso não foi culpa sua. Número do erro: ${numero}.`}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 52, minWidth: 220, borderRadius: 14, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Tentar de novo</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={estado === 'enviado' ? undefined : avisar} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: cor.dourado, fontSize: 15, textDecorationLine: 'underline' }}>{estado === 'enviado' ? 'Enviado para a equipe. Obrigado!' : estado === 'enviando' ? 'Enviando…' : estado === 'falhou' ? 'Não foi possível enviar. Toque para tentar de novo' : 'Enviar este erro para a equipe'}</Text>
      </Pressable>
    </View>
  );
}

export default function Layout() {
  const [fontesProntas, erroFontes] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold, Inter_400Regular, Inter_500Medium, Inter_700Bold, Archivo_600SemiBold, Archivo_700Bold, WorkSans_400Regular, WorkSans_500Medium, WorkSans_600SemiBold, WorkSans_700Bold });
  const pronto = fontesProntas || Boolean(erroFontes);

  // Na internet: se o link abrir direto numa tela de dentro (o celular guarda a última página), mostra a abertura com a logo e o carregamento primeiro.
  useEffect(() => {
    if (!pronto || Platform.OS !== 'web') return;
    try {
      if (!globalThis.sessionStorage?.getItem('agrovinc_abertura') && !['', '/', '/app', '/app/'].includes(globalThis.location?.pathname ?? '/')) { const t = setTimeout(() => router.replace('/'), 60); return () => clearTimeout(t); }
    } catch { /* sem armazenamento: segue */ }
  }, [pronto]);

  // Segurança: se o app abrir direto em outra tela (link), a abertura nativa some mesmo assim.
  useEffect(() => {
    if (!pronto) return undefined;
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, [pronto]);

  if (!pronto) return null;
  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.fundo }, animation: 'slide_from_right' }}>
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
      </Stack>
      <AvisoSemRede />
      <Ajudante />
    </SafeAreaProvider>
  );
}
