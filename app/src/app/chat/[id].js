import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, FlatList, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { api } from '../../servicos/api';
import { enfileirar, esvaziarFila, novaChave, pendentesDaConversa } from '../../servicos/fila';
import { arquivoBase64 } from '../../lib/arquivo';
import { FotoDoChat, VozDoChat } from '../../componentes/MidiaDoChat';
import BarraNegocio from '../../componentes/BarraNegocio';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { cor, fonte, raio } from '../../tema';

const INTERVALO_MS = 5000; // o app pergunta ao servidor por mensagens novas a cada 5 segundos enquanto a conversa está aberta

function IconeVoltar() { return <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={cor.texto} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><Path d="M15 18l-6-6 6-6" /></Svg>; }
function IconeEnviar() { return <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round"><Path d="M22 2L11 13" /><Path d="M22 2l-7 20-4-9-9-4 20-7z" /></Svg>; }

const hora = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export default function Chat() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const [conversa, setConversa] = useState(null);
  const [negocio, setNegocio] = useState(null);
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [bloqueio, setBloqueio] = useState(null); // mensagem barrada pelo filtro de contato
  const [carregado, setCarregado] = useState(false);
  const [pendentes, setPendentes] = useState(() => pendentesDaConversa(id)); // mensagens que ainda não saíram por falta de internet
  const [gravando, setGravando] = useState(false);
  const [menu, setMenu] = useState(false); // "⋯": denunciar ou bloquear a outra pessoa
  const [segundos, setSegundos] = useState(0);
  const segRef = useRef(0);
  const gravador = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const lista = useRef(null);
  const ultimo = useRef(0);

  const buscar = useCallback(async (primeira = false) => {
    try {
      const r = await api(`/conversas/${id}/mensagens?depois=${primeira ? 0 : ultimo.current}`);
      setConversa(r.conversa); setNegocio(r.negocio ?? null);
      if (r.itens.length) {
        ultimo.current = r.itens[r.itens.length - 1].id;
        setMensagens((m) => (primeira ? r.itens : [...m, ...r.itens.filter((n) => !m.some((x) => x.id === n.id))]));
        setTimeout(() => lista.current?.scrollToEnd({ animated: !primeira }), 60);
      }
      setCarregado(true);
    } catch (e) { if (!(await tratarErroDeAcesso(e)) && primeira) { setErro(e.message); setCarregado(true); } }
  }, [id]);

  useEffect(() => {
    buscar(true);
    const t = setInterval(async () => {
      if (pendentesDaConversa(id).length) {
        const r = await esvaziarFila();
        setPendentes(pendentesDaConversa(id));
        if (r.recusados.length) setErro(r.recusados[0].motivo);
      }
      buscar(false);
    }, INTERVALO_MS);
    return () => clearInterval(t);
  }, [buscar, id]);

  useEffect(() => {
    if (!gravando) return undefined;
    const t = setInterval(() => { segRef.current += 1; setSegundos(segRef.current); if (segRef.current >= 120) terminarGravacao(true); }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gravando]);

  async function enviar() {
    const corpo = texto.trim();
    if (!corpo || enviando) return;
    setErro(null); setBloqueio(null); setEnviando(true);
    const chaveEnvio = novaChave();
    try {
      await api(`/conversas/${id}/mensagens`, { metodo: 'POST', corpo: { corpo, chaveEnvio } });
      setTexto('');
      await buscar(false);
    } catch (e) {
      if (e.status === 0) { // sem internet: guarda e envia sozinho quando voltar
        const item = enfileirar(id, corpo); setPendentes(pendentesDaConversa(id)); setTexto(''); void item;
      } else if (e.dados?.codigo === 'mensagem_bloqueada') setBloqueio(e.message);
      else if (!(await tratarErroDeAcesso(e))) setErro(e.message);
    } finally { setEnviando(false); }
  }

  async function mandarMidia(corpo) {
    setErro(null); setEnviando(true);
    try { await api(`/conversas/${id}/midia`, { metodo: 'POST', corpo: { ...corpo, chaveEnvio: novaChave() } }); await buscar(false); }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.status === 0 ? 'Sem internet. Foto e voz só saem com conexão; tente de novo.' : e.message); }
    finally { setEnviando(false); }
  }
  async function enviarFoto(origem) {
    const pedir = origem === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
    if (!(await pedir()).granted) { setErro('Permita o acesso nas configurações do celular para enviar foto.'); return; }
    const abrir = origem === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await abrir({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled) return;
    try {
      const img = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 1280 }).renderAsync(); // sobe rápido mesmo com sinal fraco
      const s = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
      await mandarMidia({ tipo: 'foto', dados: s.base64 });
    } catch { setErro('Não deu para preparar a foto. Tente outra.'); }
  }
  async function comecarGravacao() {
    setErro(null);
    if (!(await requestRecordingPermissionsAsync()).granted) { setErro('Permita o microfone nas configurações do celular para enviar voz.'); return; }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await gravador.prepareToRecordAsync(); gravador.record(); segRef.current = 0; setSegundos(0); setGravando(true);
    } catch { setErro('Não deu para gravar agora. Tente de novo.'); }
  }
  async function terminarGravacao(enviar) {
    setGravando(false);
    const dur = segRef.current;
    try {
      await gravador.stop();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (!enviar || !gravador.uri) return;
      if (dur < 1) { setErro('Segure um pouco mais para gravar.'); return; }
      await mandarMidia({ tipo: 'voz', dados: await arquivoBase64(gravador.uri), mime: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4', duracaoSeg: Math.min(dur, 120) });
    } catch { setErro('Não deu para enviar a gravação.'); }
  }
  const opcoesAnexo = () => (Platform.OS === 'web' ? enviarFoto('galeria') : Alert.alert('Enviar foto', undefined, [{ text: 'Tirar foto', onPress: () => enviarFoto('camera') }, { text: 'Escolher da galeria', onPress: () => enviarFoto('galeria') }, { text: 'Cancelar', style: 'cancel' }]));

  function renderMensagem({ item }) {
    if (item.pendente) return (
      <View style={[estilos.bolhaWrap, { justifyContent: 'flex-end' }]}><View style={[estilos.bolha, estilos.bolhaMeu, { opacity: 0.6 }]}>
        <Text style={[estilos.bolhaTexto, { color: '#FFFFFF' }]}>{item.corpo}</Text><Text style={[estilos.hora, { color: 'rgba(255,255,255,0.8)' }]}>sem internet · sai quando voltar</Text></View></View>
    );
    if (item.sistema) return <View style={estilos.sistema}><Text style={estilos.sistemaTexto}>{item.corpo}</Text></View>;
    return (
      <View style={[estilos.bolhaWrap, item.minha ? { justifyContent: 'flex-end' } : { justifyContent: 'flex-start' }]}>
        <View style={[estilos.bolha, item.minha ? estilos.bolhaMeu : estilos.bolhaOutro]}>
          {item.tipo === 'foto' ? <FotoDoChat conversaId={id} mensagemId={item.id} />
            : item.tipo === 'voz' ? <VozDoChat conversaId={id} mensagemId={item.id} duracaoSeg={item.duracaoSeg} minha={item.minha} />
            : <Text style={[estilos.bolhaTexto, item.minha && { color: '#FFFFFF' }]}>{item.corpo}</Text>}
          <Text style={[estilos.hora, item.minha && { color: 'rgba(255,255,255,0.7)' }]}>{hora(item.em)}{item.minha && item.lida ? ' · lida' : ''}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo, paddingTop: insets.top }}>
      <StatusBar style="dark" />
      <View style={estilos.topo}>
        <Pressable onPress={() => router.back()} style={estilos.btnVoltar} hitSlop={8} accessibilityRole="button" accessibilityLabel="Voltar"><IconeVoltar /></Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => conversa?.anuncioId && router.push(`/anuncio/${conversa.anuncioId}`)} accessibilityRole="button">
          <Text style={estilos.topoNome} numberOfLines={1}>{conversa?.outroNome ?? 'Conversa'}</Text>
          <Text style={estilos.topoSub} numberOfLines={1}>{conversa?.titulo ?? 'Chat da AGROVINC'}</Text>
        </Pressable>
        {conversa?.outroId ? (
          <Pressable onPress={() => setMenu((m) => !m)} style={estilos.btnVoltar} hitSlop={8} accessibilityRole="button" accessibilityLabel="Mais opções: denunciar ou bloquear">
            <Text style={{ fontSize: 24, lineHeight: 26, color: cor.texto }}>⋯</Text>
          </Pressable>
        ) : null}
      </View>
      <BarraNegocio negocio={negocio} aoMudar={() => buscar(false)} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        {!carregado ? <ActivityIndicator color={cor.dourado} style={{ marginTop: 30 }} /> : (
          <FlatList
            ref={lista}
            data={[...mensagens, ...pendentes.map((p) => ({ id: `p-${p.chave}`, pendente: true, corpo: p.corpo }))]}
            keyExtractor={(m) => String(m.id)}
            renderItem={renderMensagem}
            contentContainerStyle={{ padding: 14, paddingBottom: 20, gap: 8 }}
            ListEmptyComponent={<Text style={estilos.vazio}>{erro ?? 'Ninguém escreveu ainda. Diga olá e combine os detalhes por aqui.'}</Text>}
          />
        )}
        {bloqueio && (
          <View style={estilos.alerta} accessibilityLiveRegion="polite">
            <Text style={estilos.alertaTitulo}>Mensagem não enviada</Text>
            <Text style={estilos.alertaCorpo}>{bloqueio}</Text>
            <Pressable onPress={() => router.push('/planos')} style={({ pressed }) => [estilos.alertaBotao, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={estilos.alertaBotaoTexto}>Conhecer o Plano Básico</Text>
            </Pressable>
          </View>
        )}
        {erro && carregado && mensagens.length > 0 ? <Text style={[estilos.alertaCorpo, { color: cor.erro, paddingHorizontal: 16, paddingBottom: 6 }]}>{erro}</Text> : null}
        {conversa?.bloqueado ? (
          <Text style={[estilos.vazio, { paddingBottom: insets.bottom + 14 }]}>Você bloqueou esta pessoa, ou ela bloqueou você.</Text>
        ) : (
          <View style={[estilos.barra, { paddingBottom: insets.bottom + 10 }]}>
            {gravando ? (
              <>
                <Pressable onPress={() => terminarGravacao(false)} accessibilityRole="button" accessibilityLabel="Cancelar gravação" style={estilos.btnRedondo}><Text style={{ fontSize: 18, color: cor.erro }}>✕</Text></Pressable>
                <Text style={[estilos.campo, { color: cor.erro, textAlignVertical: 'center', paddingTop: 12 }]} accessibilityLiveRegion="polite">● Gravando {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')}</Text>
                <Pressable onPress={() => terminarGravacao(true)} accessibilityRole="button" accessibilityLabel="Enviar gravação" style={estilos.btnEnviar}><IconeEnviar /></Pressable>
              </>
            ) : (<>
            <Pressable onPress={opcoesAnexo} disabled={enviando} accessibilityRole="button" accessibilityLabel="Enviar foto" style={estilos.btnRedondo}><Text style={{ fontSize: 20 }}>📷</Text></Pressable>
            <TextInput value={texto} onChangeText={(t) => { setTexto(t); if (bloqueio) setBloqueio(null); }} placeholder="Escreva uma mensagem..."
              placeholderTextColor={cor.textoApagado} style={estilos.campo} multiline maxLength={1000} accessibilityLabel="Mensagem" />
            <Pressable onPress={enviar} disabled={!texto.trim() || enviando} accessibilityRole="button" accessibilityLabel="Enviar"
              style={({ pressed }) => [estilos.btnEnviar, (!texto.trim() || enviando) && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}>
              {enviando ? <ActivityIndicator color="#FFFFFF" /> : <IconeEnviar />}
            </Pressable>
            {!texto.trim() && <Pressable onPress={comecarGravacao} disabled={enviando} accessibilityRole="button" accessibilityLabel="Gravar mensagem de voz" style={estilos.btnRedondo}><Text style={{ fontSize: 20 }}>🎤</Text></Pressable>}
            </>)}
          </View>
        )}
      </KeyboardAvoidingView>
      {menu && conversa?.outroId ? (
        <View style={[estilos.menu, { top: insets.top + 54 }]}>
          <Pressable onPress={() => { setMenu(false); router.push({ pathname: `/denunciar-pessoa/${conversa.outroId}`, params: { nome: conversa.outroNome, conversa: String(id) } }); }}
            style={estilos.menuItem} accessibilityRole="button">
            <Text style={estilos.menuTexto}>Denunciar {conversa.outroNome}</Text>
          </Pressable>
          <Pressable onPress={() => { setMenu(false); router.push({ pathname: `/bloquear/${conversa.outroId}`, params: { nome: conversa.outroNome } }); }}
            style={estilos.menuItem} accessibilityRole="button">
            <Text style={estilos.menuTexto}>Bloquear {conversa.outroNome}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  menu: { position: 'absolute', right: 12, zIndex: 20, elevation: 8, backgroundColor: cor.folha, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, minWidth: 220, overflow: 'hidden' },
  menuItem: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: cor.borda },
  menuTexto: { fontFamily: fonte.media, fontSize: 15, color: cor.texto },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: cor.borda, backgroundColor: cor.folha },
  btnVoltar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  btnRedondo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  topoNome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  topoSub: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, marginTop: 1 },
  sistema: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: raio.campo, backgroundColor: cor.verdeClaro, maxWidth: '92%' },
  sistemaTexto: { fontFamily: fonte.media, fontSize: 12, color: cor.textoSuave, textAlign: 'center', lineHeight: 17 },
  bolhaWrap: { flexDirection: 'row' },
  bolha: { maxWidth: '82%', paddingVertical: 9, paddingHorizontal: 13, borderRadius: raio.cartao, gap: 3 },
  bolhaMeu: { backgroundColor: cor.dourado, borderBottomRightRadius: 4 },
  bolhaOutro: { backgroundColor: cor.folha, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: cor.borda },
  bolhaTexto: { fontFamily: fonte.normal, fontSize: 15, color: cor.texto, lineHeight: 21 },
  hora: { fontFamily: fonte.normal, fontSize: 10, color: cor.textoApagado, alignSelf: 'flex-end' },
  vazio: { fontFamily: fonte.normal, fontSize: 14, color: cor.textoApagado, textAlign: 'center', paddingHorizontal: 30, marginTop: 20, lineHeight: 21 },
  alerta: { marginHorizontal: 14, marginBottom: 10, padding: 14, borderRadius: raio.cartao, backgroundColor: cor.aviso, borderWidth: 1, borderColor: cor.borda },
  alertaTitulo: { fontFamily: fonte.forte, fontSize: 13, color: cor.texto, marginBottom: 4 },
  alertaCorpo: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave, lineHeight: 18, marginBottom: 10 },
  alertaBotao: { minHeight: 44, backgroundColor: cor.dourado, borderRadius: raio.botao, alignItems: 'center', justifyContent: 'center' },
  alertaBotaoTexto: { fontFamily: fonte.forte, fontSize: 13, color: '#FFFFFF' },
  barra: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: cor.borda, backgroundColor: cor.folha },
  campo: { flex: 1, maxHeight: 120, backgroundColor: cor.campo, borderWidth: 1, borderColor: cor.borda, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, fontFamily: fonte.normal, fontSize: 15, color: cor.texto },
  btnEnviar: { width: 48, height: 48, borderRadius: 24, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center' },
});
