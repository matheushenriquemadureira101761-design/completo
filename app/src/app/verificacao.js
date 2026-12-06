import { useCallback, useState } from 'react';
import { View, Text, Image, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { cor, fonte, raio, sombra } from '../tema';

const TIPOS = [['cnh', 'CNH'], ['rg', 'RG'], ['cnpj', 'Cartão CNPJ'], ['crlv', 'Documento do veículo']];

/** Confirmar identidade: foto do documento, conferida pela equipe. Quem passa ganha o selo "verificado". */
export default function Verificacao() {
  const [estado, setEstado] = useState(null);
  const [tipo, setTipo] = useState('cnh');
  const [foto, setFoto] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const carregar = useCallback(() => { api('/me/verificacao').then(setEstado).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }); }, []);
  useFocusEffect(carregar);

  async function escolher(origem) {
    setErro(null);
    const pedir = origem === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
    if (!(await pedir()).granted) { setErro('Permita o acesso nas configurações do celular para enviar o documento.'); return; }
    const abrir = origem === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await abrir({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    try {
      const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1600 }).renderAsync();
      const s = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
      setFoto({ uri: s.uri, base64: s.base64 });
    } catch { setErro('Não deu para preparar a foto. Tente outra.'); }
  }
  async function enviar() {
    setErro(null); setEnviando(true);
    try { setEstado(await api('/me/verificacao', { metodo: 'POST', corpo: { tipo, foto: foto.base64 } })); setFoto(null); }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setEnviando(false); }
  }
  const ult = estado?.ultima;
  return (
    <Tela compacto titulo="Confirmar identidade" subtitulo="Ganhe o selo de verificado">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {estado === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {estado?.verificado && <View style={estilos.cartao}><Text style={estilos.ok}>Identidade confirmada</Text><Texto suave>Seu perfil aparece com o selo de verificado para quem vê seus anúncios.</Texto></View>}
      {estado && !estado.verificado && ult?.status === 'pendente' && <View style={estilos.cartao}><Text style={estilos.titulo}>Documento em análise</Text><Texto suave>Nossa equipe confere e você recebe um aviso com o resultado.</Texto></View>}
      {estado && !estado.verificado && ult?.status !== 'pendente' && (
        <View style={estilos.cartao}>
          {ult?.status === 'recusada' && <Mensagem>Documento recusado: {ult.motivo}. Envie outra foto.</Mensagem>}
          <Text style={estilos.titulo}>Qual documento você vai enviar?</Text>
          <View style={estilos.linha}>{TIPOS.map(([v, n]) => (
            <Pressable key={v} onPress={() => setTipo(v)} accessibilityRole="radio" accessibilityState={{ checked: tipo === v }} style={[estilos.opcao, tipo === v && estilos.on]}>
              <Text style={{ fontFamily: fonte.media, fontSize: 14, color: tipo === v ? '#FFFFFF' : cor.textoSuave }}>{n}</Text>
            </Pressable>))}</View>
          <Texto suave style={{ fontSize: 13 }}>Foto nítida, com o documento inteiro e sem reflexo. Só a equipe vê, e o arquivo é apagado depois da conferência.</Texto>
          {foto && <Image source={{ uri: foto.uri }} style={estilos.previa} accessibilityLabel="Prévia do documento" />}
          <Botao tipo="contorno" titulo="Tirar foto" aoTocar={() => escolher('camera')} />
          <Botao tipo="contorno" titulo="Escolher da galeria" aoTocar={() => escolher('galeria')} />
          <Botao titulo="Enviar para análise" aoTocar={enviar} carregando={enviando} desligado={!foto} />
        </View>
      )}
    </Tela>
  );
}
const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 10, ...sombra.suave },
  titulo: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  ok: { fontFamily: fonte.titulo, fontSize: 20, color: cor.ok },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, justifyContent: 'center' },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  previa: { width: '100%', height: 200, borderRadius: 12, resizeMode: 'contain', backgroundColor: cor.verdeClaro },
});
