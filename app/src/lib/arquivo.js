// Lê um arquivo local (foto ou áudio gravado) como base64 para enviar ao servidor. Funciona no celular e no navegador.
import { Platform } from 'react-native';

export async function arquivoBase64(uri) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return new Promise((ok, falha) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1]); l.onerror = falha; l.readAsDataURL(blob); });
  }
  const FS = await import('expo-file-system/legacy');
  return FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
}
