// Escolhe (câmera ou galeria) e prepara uma foto para enviar: reduz e comprime para subir rápido mesmo com sinal fraco.
import { Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Devolve { uri, base64 } ou null se a pessoa cancelou. Lança Error com mensagem em português se faltar permissão. */
export async function pegarFoto(origem, { largura = 1280, quadrada = false, qualidade = 0.7 } = {}) {
  const pedir = origem === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
  if (!(await pedir()).granted) throw new Error(origem === 'camera' ? 'Para tirar foto, permita o uso da câmera nas configurações do celular.' : 'Para escolher fotos, permita o acesso às fotos nas configurações do celular.');
  const abrir = origem === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const r = await abrir({ mediaTypes: ['images'], quality: 1, ...(quadrada ? { allowsEditing: true, aspect: [1, 1] } : {}) });
  if (r.canceled) return null;
  const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: largura }).renderAsync();
  const s = await img.saveAsync({ compress: qualidade, format: SaveFormat.JPEG, base64: true });
  return { uri: s.uri, base64: s.base64 };
}

/** Pergunta "câmera ou galeria?" (no navegador vai direto para a galeria). */
export function escolherOrigem() {
  if (Platform.OS === 'web') return Promise.resolve('galeria');
  return new Promise((ok) => Alert.alert('Enviar foto', undefined, [
    { text: 'Tirar foto', onPress: () => ok('camera') }, { text: 'Escolher da galeria', onPress: () => ok('galeria') }, { text: 'Cancelar', style: 'cancel', onPress: () => ok(null) },
  ], { cancelable: true, onDismiss: () => ok(null) }));
}
