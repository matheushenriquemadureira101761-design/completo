import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from './api';
import { router } from 'expo-router';
import { destinoDoAviso } from './avisos';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Pede permissão e registra o aparelho para receber os avisos (vence amanhã, teste acabando...). */
export async function registrarNotificacoes() {
  try {
    if (!Device.isDevice) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Avisos', importance: Notifications.AndroidImportance.HIGH });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return null;
    // O projectId aparece depois de rodar "npx eas-cli init" (fica em app.json → extra.eas.projectId)
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/me/push', { metodo: 'POST', corpo: { token: data, plataforma: Platform.OS } });
    return data;
  } catch {
    return null; // aviso no celular é um extra: se falhar, o app segue normal
  }
}

// Tocar no aviso do celular (app aberto, em segundo plano ou fechado) abre a tela certa.
Notifications.addNotificationResponseReceivedListener((resposta) => {
  const d = resposta?.notification?.request?.content?.data ?? {};
  const destino = destinoDoAviso({ tipo: d.tipo, dados: d });
  if (destino) setTimeout(() => router.push(destino), 300);
});
