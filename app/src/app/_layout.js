import { useEffect } from 'react';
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
import AvisoSemRede from '../componentes/AvisoSemRede';
import Ajudante from '../componentes/Ajudante';

// A abertura nativa (símbolo sobre fundo escuro) fica até a foto da abertura carregar (ver app/index.js).
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 350, fade: true });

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
