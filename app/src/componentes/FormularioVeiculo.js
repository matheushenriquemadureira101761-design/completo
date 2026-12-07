import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { urlCompleta } from './marketplace';
import Tela from './Tela';
import { Botao, Campo, Mensagem, Rotulo } from './ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { exigirConta } from '../servicos/gate';
import { TIPOS_VEICULO, CARGAS, CAMPOS, validarVeiculo } from '../lib/veiculos';
import { CampoData, CalendarioVarios } from './Calendario';
import { cor, fonte, raio } from '../tema';

const SEGMENTOS = { cargas_gerais: 'Cargas Gerais', agronegocio: 'Agronegócio' };
// Primeiro a pessoa diz o que é o veículo; só depois, se precisar, o tipo exato. Moto e carro levam carga com carretinha.
const GRUPOS = [
  { id: 'moto', nome: 'Moto', tipos: ['moto'] },
  { id: 'carro', nome: 'Carro', tipos: ['carretinha'] },
  { id: 'utilitario', nome: 'Utilitário, picape ou van', tipos: ['utilitario'] },
  { id: 'caminhao', nome: 'Caminhão', tipos: ['bau', 'carroceria', 'cacamba', 'graneleiro', 'boiadeiro', 'tanque'] },
  { id: 'carreta', nome: 'Carreta, bitrem e outros', tipos: ['sider', 'prancha', 'bitrem', 'rodotrem'] },
];
const grupoDoTipo = (t) => GRUPOS.find((g) => g.tipos.includes(t))?.id ?? null;
const CHAVE = { capacidade: 'capacidadeKg', comprimento: 'comprimentoM', largura: 'larguraM', altura: 'alturaM' };

function Opcao({ ativo, titulo, aoTocar, papel = 'checkbox' }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole={papel} accessibilityState={{ checked: ativo }}
      style={[estilos.opcao, ativo && { borderColor: cor.dourado, backgroundColor: cor.verdeClaro }]}>
      <Text style={{ fontFamily: fonte.media, fontSize: 14, color: ativo ? cor.dourado : cor.textoSuave }}>{titulo}</Text>
    </Pressable>
  );
}

/** Cadastro único do veículo. Sem `veiculoId`: cria. Com `veiculoId`: carrega e edita. */
export default function FormularioVeiculo({ veiculoId = null }) {
  const editando = Boolean(veiculoId);
  const [tipo, setTipo] = useState(null);
  const [grupo, setGrupo] = useState(null);
  const [eixos, setEixos] = useState(null);
  const [maisMedidas, setMaisMedidas] = useState(false);
  const [maisAgenda, setMaisAgenda] = useState(false);
  const [marcaModelo, setMarcaModelo] = useState('');
  const [medidas, setMedidas] = useState({ capacidadeKg: '', comprimentoM: '', larguraM: '', alturaM: '' });
  const [cargas, setCargas] = useState([]);
  const [segmentos, setSegmentos] = useState([]);
  const [livreDesde, setLivreDesde] = useState(null); // null = livre agora
  const [ocupados, setOcupados] = useState([]);
  const [carregado, setCarregado] = useState(!editando);
  const [enviando, setEnviando] = useState(false);
  const [fotos, setFotos] = useState([]); // { id?, uri, base64? }
  const [removidas, setRemovidas] = useState([]);
  const [erro, setErro] = useState(null);
  const [mostrarErros, setMostrarErros] = useState(false);
  // Se o veículo foi criado mas a agenda ou uma foto falhou, tocar em salvar de novo continua o MESMO veículo (não cadastra outro igual).
  const [idCriado, setIdCriado] = useState(null);

  useEffect(() => {
    if (!editando) return undefined;
    let vivo = true;
    api('/veiculos').then(({ itens }) => {
      if (!vivo) return;
      const v = itens.find((x) => String(x.id) === String(veiculoId));
      if (!v) { setErro('Veículo não encontrado.'); return; }
      setTipo(v.tipo); setGrupo(grupoDoTipo(v.tipo)); setEixos(v.eixos ?? null); setMarcaModelo(v.marcaModelo); setCargas(v.cargas); setSegmentos(v.segmentos);
      setMedidas({ capacidadeKg: v.capacidadeKg ?? '', comprimentoM: v.comprimentoM ?? '', larguraM: v.larguraM ?? '', alturaM: v.alturaM ?? '' });
      setLivreDesde(v.disponivelEm); setOcupados(v.indisponiveis ?? []);
      setFotos((v.fotos ?? []).map((f) => ({ id: f.id, uri: urlCompleta(f.url) })));
      setCarregado(true);
    }).catch(async (e) => { if (vivo && !(await tratarErroDeAcesso(e))) setErro(e.message); });
    return () => { vivo = false; };
  }, [editando, veiculoId]);

  const t = tipo ? TIPOS_VEICULO[tipo] : null;

  function escolherTipo(novo) {
    if (novo === tipo) return;
    setTipo(novo); setEixos(null);
    setCargas(TIPOS_VEICULO[novo].cargas); // começa com o que esse tipo normalmente leva; a pessoa tira o que não faz
    setSegmentos(TIPOS_VEICULO[novo].segmentos.length === 1 ? TIPOS_VEICULO[novo].segmentos : []);
  }
  const alternar = (lista, set, v) => set(lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

  // A mesma regra do servidor, rodando aqui: a pessoa vê o problema antes de enviar.
  const entrada = { tipo, marcaModelo, eixos, ...medidas, cargas, segmentosEscolhidos: segmentos };
  const conferido = validarVeiculo(entrada);

  async function escolherFoto(origem) {
    if (fotos.length >= 6) return;
    const pedir = origem === 'camera' ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
    const { granted } = await pedir();
    if (!granted) { setErro(origem === 'camera' ? 'Para tirar foto, permita o uso da câmera nas configurações do celular.' : 'Para escolher fotos, permita o acesso às fotos nas configurações do celular.'); return; }
    const abrir = origem === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await abrir({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: origem !== 'camera', selectionLimit: 6 - fotos.length });
    if (r.canceled) return;
    try {
      const prontas = await Promise.all(r.assets.slice(0, 6 - fotos.length).map(async (a) => {
        const img = await ImageManipulator.manipulate(a.uri).resize({ width: 1280 }).renderAsync(); // sobe rápido mesmo com sinal fraco
        const s = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
        return { uri: s.uri, base64: s.base64 };
      }));
      setFotos((f) => [...f, ...prontas].slice(0, 6));
    } catch { setErro('Não deu para preparar a foto. Tente outra.'); }
  }
  function tirarFoto(f) {
    if (f.id) setRemovidas((r) => [...r, f.id]);
    setFotos((l) => l.filter((x) => x !== f));
  }

  async function salvar() {
    if (conferido.erro) { setMostrarErros(true); return; }
    if (!(await exigirConta('cadastrar um veículo'))) return;
    setErro(null); setEnviando(true);
    try {
      const corpo = { ...entrada };
      const jaExiste = veiculoId ?? idCriado;
      const salvo = jaExiste ? await api(`/veiculos/${jaExiste}`, { metodo: 'PUT', corpo }) : await api('/veiculos', { metodo: 'POST', corpo });
      if (!jaExiste) setIdCriado(salvo.id);
      await api(`/veiculos/${salvo.id}/disponibilidade`, { metodo: 'PATCH', corpo: { disponivelEm: livreDesde, indisponiveis: ocupados } });
      for (const fotoId of removidas) await api(`/veiculos/${salvo.id}/fotos/${fotoId}`, { metodo: 'DELETE' });
      for (const f of fotos.filter((x) => !x.id)) {
        const enviada = await api(`/veiculos/${salvo.id}/fotos`, { metodo: 'POST', corpo: { base64: f.base64 } });
        setFotos((l) => l.map((x) => (x === f ? { ...x, id: enviada.id } : x))); // já subiu: não sobe de novo se precisar tentar outra vez
      }
      router.replace(!jaExiste && salvo.anuncioId ? { pathname: '/meus-veiculos', params: { anuncio: '1' } } : '/meus-veiculos');
    } catch (e) {
      if (!(await tratarErroDeAcesso(e))) setErro(e.message);
    } finally { setEnviando(false); }
  }

  const erroDe = (campo) => (mostrarErros && conferido.campo === campo ? conferido.erro : null);

  return (
    <Tela compacto titulo={editando ? 'Editar veículo' : 'Novo veículo'} subtitulo="Cadastre uma vez e use em todos os anúncios">
      <Botao tipo="link" titulo="Voltar sem salvar" aoTocar={() => router.back()} />
      {!carregado ? (erro ? <Mensagem>{erro}</Mensagem> : <ActivityIndicator color={cor.dourado} />) : (<>
        <View style={{ gap: 8 }}>
          <Rotulo>Qual é o seu veículo?</Rotulo>
          <View style={estilos.linha}>
            {GRUPOS.map((g) => <Opcao key={g.id} papel="radio" ativo={grupo === g.id} titulo={g.nome} aoTocar={() => { setGrupo(g.id); if (g.tipos.length === 1) escolherTipo(g.tipos[0]); else if (!g.tipos.includes(tipo)) { setTipo(null); setEixos(null); } }} />)}
          </View>
          {GRUPOS.find((g) => g.id === grupo)?.tipos.length > 1 && (<>
            <Rotulo>Que tipo?</Rotulo>
            <View style={estilos.linha}>
              {GRUPOS.find((g) => g.id === grupo).tipos.map((id) => <Opcao key={id} papel="radio" ativo={tipo === id} titulo={TIPOS_VEICULO[id].nome} aoTocar={() => escolherTipo(id)} />)}
            </View>
          </>)}
          {(grupo === 'moto' || grupo === 'carro') && <Text style={estilos.ajuda}>Moto e carro levam carga com carretinha. Informe os dados da carretinha.</Text>}
          {erroDe('tipo') && <Mensagem>{erroDe('tipo')}</Mensagem>}
        </View>

        {t && (<>
          <Campo rotulo="Marca e modelo" placeholder={grupo === 'moto' ? 'Ex.: Honda CG 160' : grupo === 'carro' ? 'Ex.: Fiat Strada com carretinha' : 'Ex.: Mercedes-Benz Atego 2426'} value={marcaModelo} onChangeText={setMarcaModelo} maxLength={60} erro={erroDe('marcaModelo')} />
          {t.campos.filter((c) => c === 'capacidade').map((c) => (
            <Campo key={c} rotulo={`${t.rotuloCapacidade ?? CAMPOS[c].nome} (${CAMPOS[c].unidade})`} keyboardType="numeric"
              value={String(medidas[CHAVE[c]] ?? '')} onChangeText={(v) => setMedidas((m) => ({ ...m, [CHAVE[c]]: v }))} erro={erroDe(CHAVE[c])}
              placeholder={c === 'capacidade' ? `Entre ${t.capacidadeKg[0].toLocaleString('pt-BR')} e ${t.capacidadeKg[1].toLocaleString('pt-BR')}` : undefined} />
          ))}

          {t.eixos && (
            <View style={{ gap: 8 }}>
              <Rotulo>Quantos eixos? (opcional)</Rotulo>
              <View style={estilos.linha}>{t.eixos.map((n) => <Opcao key={n} papel="radio" ativo={eixos === n} titulo={String(n)} aoTocar={() => setEixos(eixos === n ? null : n)} />)}</View>
            </View>
          )}
          {t.campos.some((c) => c !== 'capacidade') && (
            <View style={{ gap: 10 }}>
              <Pressable onPress={() => setMaisMedidas((m) => !m)} accessibilityRole="button" style={estilos.opcao}><Text style={{ fontFamily: fonte.media, fontSize: 14, color: cor.textoSuave }}>{maisMedidas ? 'Esconder medidas' : 'Informar medidas (opcional)'}</Text></Pressable>
              {maisMedidas && t.campos.filter((c) => c !== 'capacidade').map((c) => (
                <Campo key={c} rotulo={`${CAMPOS[c].nome} (${CAMPOS[c].unidade})`} keyboardType="numeric" value={String(medidas[CHAVE[c]] ?? '')} onChangeText={(v) => setMedidas((m) => ({ ...m, [CHAVE[c]]: v }))} erro={erroDe(CHAVE[c])} />
              ))}
            </View>
          )}

          <View style={{ gap: 8 }}>
            <Rotulo>Que cargas ele aceita?</Rotulo>
            <View style={estilos.linha}>
              {t.cargas.map((c) => <Opcao key={c} ativo={cargas.includes(c)} titulo={CARGAS[c].nome} aoTocar={() => alternar(cargas, setCargas, c)} />)}
            </View>
            {erroDe('cargas') && <Mensagem>{erroDe('cargas')}</Mensagem>}
          </View>

          {t.segmentos.length > 1 ? (
            <View style={{ gap: 8 }}>
              <Rotulo>Em qual segmento você atua com ele?</Rotulo>
              <View style={estilos.linha}>
                {t.segmentos.map((s) => <Opcao key={s} ativo={segmentos.includes(s)} titulo={SEGMENTOS[s]} aoTocar={() => alternar(segmentos, setSegmentos, s)} />)}
              </View>
              <Text style={estilos.ajuda}>Este tipo de veículo pode servir aos dois. Marque só onde ele realmente atua.</Text>
              {erroDe('segmentosEscolhidos') && <Mensagem>{erroDe('segmentosEscolhidos')}</Mensagem>}
            </View>
          ) : (
            <Text style={estilos.ajuda}>Aparece em: {SEGMENTOS[t.segmentos[0]]}</Text>
          )}

          <View style={{ gap: 8 }}>
            <Rotulo>Fotos do veículo (até 6)</Rotulo>
            <Text style={estilos.ajuda}>Quem contrata vê estas fotos. Mostre a frente, a lateral e a carroceria.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {fotos.map((f) => (
                <View key={f.id ?? f.uri} style={estilos.foto}>
                  <Image source={{ uri: f.uri }} style={{ width: 96, height: 96, borderRadius: raio.campo }} accessibilityIgnoresInvertColors />
                  <Pressable onPress={() => tirarFoto(f)} accessibilityRole="button" accessibilityLabel="Remover foto" style={estilos.fotoX}><Text style={{ color: '#FFFFFF', fontFamily: fonte.forte, fontSize: 14 }}>×</Text></Pressable>
                </View>
              ))}
              {fotos.length < 6 && (<>
                <Pressable onPress={() => escolherFoto('galeria')} accessibilityRole="button" style={estilos.fotoNova}><Text style={estilos.fotoNovaTexto}>Galeria</Text></Pressable>
                <Pressable onPress={() => escolherFoto('camera')} accessibilityRole="button" style={estilos.fotoNova}><Text style={estilos.fotoNovaTexto}>Câmera</Text></Pressable>
              </>)}
            </ScrollView>
          </View>

          <Pressable onPress={() => setMaisAgenda((m) => !m)} accessibilityRole="button" style={estilos.opcao}><Text style={{ fontFamily: fonte.media, fontSize: 14, color: cor.textoSuave }}>{maisAgenda ? 'Esconder agenda' : 'Agenda do veículo (opcional)'}</Text></Pressable>
          {maisAgenda && <View style={{ gap: 10 }}>
            <CampoData rotulo="Livre a partir de" valor={livreDesde} aoMudar={setLivreDesde} vazio="Livre agora" ajuda="Deixe como está se o veículo já está livre." />
            {livreDesde ? <Pressable onPress={() => setLivreDesde(null)} accessibilityRole="button" style={estilos.opcao}><Text style={{ fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave }}>Voltar para "Livre agora"</Text></Pressable> : null}
            <Rotulo>Dias em que já está ocupado</Rotulo>
            <CalendarioVarios valores={ocupados} aoMudar={setOcupados} />
            <Text style={estilos.ajuda}>{ocupados.length ? `${ocupados.length} dia(s) marcado(s). Toque de novo para desmarcar.` : 'Toque nos dias em que o veículo não pode trabalhar.'} A agenda é só deste veículo.</Text>
          </View>}
        </>)}

        {erro && <Mensagem>{erro}</Mensagem>}
        <Botao titulo={editando ? 'Salvar veículo' : 'Cadastrar veículo'} carregando={enviando} desligado={!t} aoTocar={salvar} />
      </>)}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  ajuda: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, lineHeight: 17 },
  foto: { width: 96, height: 96 },
  fotoX: { position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(14,42,29,0.8)', alignItems: 'center', justifyContent: 'center' },
  fotoNova: { width: 96, height: 96, borderRadius: raio.campo, borderWidth: 1.5, borderStyle: 'dashed', borderColor: cor.verde, alignItems: 'center', justifyContent: 'center', backgroundColor: cor.verdeClaro },
  fotoNovaTexto: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde },
});
