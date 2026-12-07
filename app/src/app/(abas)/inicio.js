import { useCallback, useState } from 'react';
import { View, Text, Image, ScrollView, Pressable, RefreshControl, Dimensions, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import GridAcoes from '../../componentes/GridAcoes';
import BotaoAjuda from '../../componentes/BotaoAjuda';
import { useEscala } from '../../servicos/letras';
import { Icone } from '../../componentes/icones';
import FundoHero from '../../componentes/FundoHero';
import { FotoAnuncio } from '../../componentes/marketplace';
import { api } from '../../servicos/api';
import { obterToken } from '../../servicos/sessao';
import { telaDaSituacao } from '../../servicos/rota';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { dataCurta } from '../../servicos/ganchos';
import { exigirConta } from '../../servicos/gate';
import { SEGMENTOS } from '../../servicos/segmentos';
import { cor, fonte, raio, sombra } from '../../tema';

const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
const primeiroNome = (nome) => { if (!nome) return ''; return String(nome).trim().split(/\s+/)[0]; };

function AvisoAssinatura({ s, aoTocar }) {
  if (!s) return null;
  let texto = null; let forte = false;
  if (s.estado === 'teste') texto = s.diasRestantes === 1 ? `Último dia do teste do Básico` : `Teste do Básico · ${s.diasRestantes} dias`;
  if (s.estado === 'vence_hoje') { texto = 'Sua assinatura vence hoje'; forte = true; }
  if (s.estado === 'atrasada') { texto = `Venceu · volta ao Gratuito em ${dataCurta(s.pausaEm)}`; forte = true; }
  if (!texto) return null;
  return (
    <View style={{ paddingHorizontal: 20, marginTop: -4, marginBottom: 10, alignItems: 'flex-start' }}>
      <Pressable onPress={aoTocar} style={({ pressed }) => [{
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: forte ? '#F3F6F2' : '#FFFFFF',
        borderWidth: 1, borderColor: cor.borda,
        paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999,
      }, pressed && { opacity: 0.85 }]}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: forte ? cor.verde : cor.ok }} />
        <Text style={{ fontFamily: fonte.media, fontSize: 11, color: forte ? cor.verde : cor.textoSuave, letterSpacing: 0.3 }}>{texto}</Text>
      </Pressable>
    </View>
  );
}

export default function Inicio() {
  const insets = useSafeAreaInsets();
  const escala = useEscala();
  const [usuario, setUsuario] = useState(null);
  const [situacao, setSituacao] = useState(null);
  const [erro, setErro] = useState(null);
  const [atualizando, setAtualizando] = useState(false);
  const [avisos, setAvisos] = useState(0);
  const [rotaDestaque, setRotaDestaque] = useState(null);
  const [semVeiculo, setSemVeiculo] = useState(false);
  const [visitante, setVisitante] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    // Sem conta (visitante): não há perfil, avisos nem rota; só navegação.
    if (!(await obterToken())) { setUsuario(null); setSituacao(null); setVisitante(true); return; }
    setVisitante(false);
    try {
      const r = await api('/me');
      setUsuario(r?.usuario || null);
      api('/veiculos').then((x) => setSemVeiculo((x?.itens ?? []).length === 0)).catch(() => setSemVeiculo(false));
      api('/estrada').then((x) => setRotaDestaque(x?.itens?.[0] ?? null)).catch(() => {});
      api('/notificacoes/nao-lidas').then((x) => setAvisos(x?.naoLidas ?? 0)).catch(() => {});
      setSituacao(r?.situacao || null);
      const destino = telaDaSituacao(r?.situacao);
      if (destino) { router.replace(destino); return; }
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, []);

  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function puxar() { setAtualizando(true); await carregar(); setAtualizando(false); }

  async function abrirAcao(a) {
    // "Preciso" leva pra Buscar (acesso livre).
    // "Ofereço" leva pra Anunciar (exige conta — mas o próprio formulário também valida).
    if (a.verbo === 'Preciso') {
      router.push({ pathname: '/(abas)/buscar', params: { categoria: a.titulo.toLowerCase() } });
      return;
    }
    // Deixa o usuário ver a tela de anunciar; o gate só dispara ao tentar publicar.
    router.push({ pathname: '/(abas)/anunciar', params: { categoria: a.titulo.toLowerCase() } });
  }

  const nome = primeiroNome(usuario?.nome);
  // Quem tem conta vê só o que combina com o perfil escolhido; visitante vê tudo para conhecer.
  const oferece = !usuario || Boolean(usuario.fornecedor);
  const precisa = !usuario || Boolean(usuario.contratante);

  return (
    <View style={{ flex: 1, backgroundColor: cor.fundo }}>
      <StatusBar style="light" />
      <ScrollView refreshControl={<RefreshControl refreshing={atualizando} onRefresh={puxar} tintColor={cor.verde} />} contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={[estilos.hero, { paddingTop: insets.top + 12 }]}>
          <FundoHero />
          <View style={estilos.marcaLinha}>
            <Image source={require('../../../assets/logo-sem-frase.png')} resizeMode="contain" accessibilityLabel="AGROVINC" style={{ width: 82, height: 53 }} />
            <BotaoAjuda estilo={{ marginLeft: 'auto', marginRight: 8 }} />
            <Pressable accessibilityRole="button" accessibilityLabel={avisos ? `Avisos, ${avisos} não lidos` : 'Avisos'} onPress={() => router.push('/notificacoes')} style={[estilos.perfil, { marginRight: 8 }]}>
              <Icone nome="sino" cor="#FFFFFF" t={19} />
              {avisos > 0 ? <View style={estilos.contador}><Text style={estilos.contadorTexto}>{avisos > 9 ? '9+' : avisos}</Text></View> : <View />}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Minha conta" onPress={() => router.push('/(abas)/conta')} style={estilos.perfil}>
              <Icone nome="conta" cor="#FFFFFF" t={20} />
            </Pressable>
          </View>
          <Text style={estilos.saudacao}>{nome || visitante ? `${saudacao()},\n${nome || 'visitante'}` : saudacao()}</Text>
          <Text style={estilos.sublinha}>{oferece && !precisa ? 'Pronto para ganhar com o seu serviço hoje?' : precisa && !oferece ? 'O que você precisa hoje?' : 'O que você precisa ou oferece hoje?'}</Text>
        </View>

        {precisa && <Pressable onPress={() => router.push('/(abas)/buscar')} style={estilos.pesquisa} accessibilityRole="button" accessibilityLabel="Pesquisar tudo">
          <Icone nome="buscar" cor={cor.verde} t={20} />
          <Text style={estilos.pesquisaTexto}>Pesquisar fretes, máquinas, serviços…</Text>
        </Pressable>}

        <AvisoAssinatura s={situacao} aoTocar={() => router.push('/planos')} />
        {visitante && (
          <Pressable onPress={() => router.push('/entrada')} accessibilityRole="button" style={estilos.convite}>
            <View style={{ flex: 1 }}>
              <Text style={estilos.conviteTitulo}>Crie sua conta grátis</Text>
              <Text style={estilos.conviteSub}>Para conversar, pedir orçamento e anunciar. Leva 1 minuto, pelo WhatsApp.</Text>
            </View>
            <Text style={estilos.conviteSeta}>›</Text>
          </Pressable>
        )}

        {/* Primeiro passo de quem oferece: cadastrar o veículo (vira anúncio sozinho e libera a rota). */}
        {oferece && semVeiculo && (
          <Pressable accessibilityRole="button" accessibilityLabel="Primeiro passo: cadastre o seu veículo" onPress={() => router.push('/veiculo/novo')} style={({ pressed }) => [estilos.guiaGrande, { marginTop: 18 }, pressed && { opacity: 0.92 }]}>
            <View style={estilos.guiaIcone}><Icone nome="fretes" cor={cor.dourado} t={30} /></View>
            <View style={{ flex: 1 }}>
              <Text style={estilos.guiaTitulo}>Primeiro passo: cadastre seu veículo</Text>
              <Text style={estilos.guiaSub}>Ele já vira um anúncio seu e libera a sua rota na estrada.</Text>
            </View>
          </Pressable>
        )}

        {/* Quem só oferece: primeiro o que mais usa (Na Estrada / publicar rota, cargas gerais e agronegócio); o Guia vem depois. Quem só precisa não vê o Guia nem a calculadora. */}
        {oferece && !precisa && (
          <Pressable accessibilityRole="button" accessibilityLabel="Na Estrada. Publique sua rota" onPress={() => router.push('/estrada')} style={({ pressed }) => [estilos.guiaGrande, pressed && { opacity: 0.92 }]}>
            <View style={estilos.guiaIcone}><Icone nome="rota" cor={cor.dourado} t={30} /></View>
            <View style={{ flex: 1 }}>
              <Text style={estilos.guiaTitulo}>Na Estrada</Text>
              <Text style={estilos.guiaSub}>Avise por onde você vai passar e ache carga para a viagem e para o retorno.</Text>
              <Text style={estilos.guiaChamada}>Publicar minha rota ›</Text>
            </View>
          </Pressable>
        )}
        {oferece && precisa && (
          <Pressable accessibilityRole="button" accessibilityLabel="Guia da região. Encontre empresas e prestadores perto de você" onPress={() => router.push('/guia')} style={({ pressed }) => [estilos.guiaGrande, pressed && { opacity: 0.92 }]}>
            <View style={estilos.guiaIcone}><Icone nome="servicos" cor={cor.dourado} t={30} /></View>
            <View style={{ flex: 1 }}>
              <Text style={estilos.guiaTitulo}>Guia da região</Text>
              <Text style={estilos.guiaSub}>Ache empresas e prestadores perto de você: oficina, drone, avião agrícola, guincho, frete e mais.</Text>
              <Text style={estilos.guiaChamada}>Abrir o guia ›</Text>
            </View>
          </Pressable>
        )}

        {oferece && !precisa && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/oportunidades')} style={({ pressed }) => [estilos.precisoCard, pressed && { opacity: 0.9 }]}>
            <View style={{ flex: 1 }}>
              <Text style={estilos.precisoTitulo}>Pedidos de clientes</Text>
              <Text style={estilos.precisoSub}>Cargas, máquinas e serviços que clientes perto de você estão pedindo.</Text>
            </View>
            <Text style={estilos.precisoSeta}>›</Text>
          </Pressable>
        )}

        {precisa && <View style={estilos.segmentos}>
          {SEGMENTOS.filter((s) => s.valor !== 'tudo').map((s) => (
            <Pressable key={s.valor} accessibilityRole="button" accessibilityLabel={`${s.nome}. ${s.resumo}`}
              onPress={() => router.push({ pathname: '/(abas)/buscar', params: s.categoria ? { categoria: s.categoria } : { segmento: s.valor } })}
              style={({ pressed }) => [estilos.segmento, pressed && { opacity: 0.85 }]}>
              <View style={[estilos.segmentoIcone, { backgroundColor: s.valor === 'agronegocio' ? cor.ouroClaro : cor.verdeClaro }]}><Icone nome={s.icone} cor={cor.dourado} t={24} /></View>
              <Text style={estilos.segmentoNome}>{s.nome}</Text>
              <Text style={estilos.segmentoResumo} numberOfLines={2}>{s.resumo}</Text>
            </Pressable>
          ))}
        </View>}

        {/* Quem OFERECE: Cargas Gerais, Agronegócio e Serviços Especializados são os lugares de cadastrar o que oferece. Quem só precisa não vê Serviços. */}
        {oferece && (
          <View style={estilos.segmentos}>
            {[
              { k: 'cg', nome: 'Cargas Gerais', resumo: 'Mudanças, móveis e entregas. Cadastre o seu frete.', icone: 'fretes', params: { categoria: 'frete', segmento: 'cargas_gerais' } },
              { k: 'ag', nome: 'Agronegócio', resumo: 'Grãos, máquinas e pranchas. Cadastre o que você oferece.', icone: 'maquinas', params: { segmento: 'agronegocio' }, ouro: true },
              { k: 'se', nome: 'Serviços Especializados', resumo: 'Manutenção, operação e assistência. Cadastre o seu serviço.', icone: 'servicos', params: { categoria: 'serviço' } },
              { k: 've', nome: 'Meus veículos', resumo: 'Cadastre seus caminhões e máquinas.', icone: 'fretes', rota: '/meus-veiculos' },
            ].filter((t) => t.k === 'se' || t.k === 've' || !precisa).map((t) => (
              <Pressable key={t.k} accessibilityRole="button" accessibilityLabel={`${t.nome}. ${t.resumo}`}
                onPress={() => (t.rota ? router.push(t.rota) : router.push({ pathname: '/(abas)/anunciar', params: t.params }))}
                style={({ pressed }) => [estilos.segmento, pressed && { opacity: 0.85 }]}>
                <View style={[estilos.segmentoIcone, { backgroundColor: t.ouro ? cor.ouroClaro : cor.verdeClaro }]}><Icone nome={t.icone} cor={cor.dourado} t={24} /></View>
                <Text style={estilos.segmentoNome}>{t.nome}</Text>
                <Text style={estilos.segmentoResumo} numberOfLines={2}>{t.resumo}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {oferece && !precisa && (
          <Pressable accessibilityRole="button" accessibilityLabel="Guia da região. Encontre empresas e prestadores perto de você" onPress={() => router.push('/guia')} style={({ pressed }) => [estilos.guiaGrande, pressed && { opacity: 0.92 }]}>
            <View style={estilos.guiaIcone}><Icone nome="servicos" cor={cor.dourado} t={30} /></View>
            <View style={{ flex: 1 }}>
              <Text style={estilos.guiaTitulo}>Guia da região</Text>
              <Text style={estilos.guiaSub}>Ache empresas e prestadores perto de você: oficina, drone, avião agrícola, guincho, frete e mais.</Text>
              <Text style={estilos.guiaChamada}>Abrir o guia ›</Text>
            </View>
          </Pressable>
        )}

        {precisa && <Pressable accessibilityRole="button" onPress={() => router.push('/preciso')} style={({ pressed }) => [estilos.precisoCard, pressed && { opacity: 0.9 }]}>
          <View style={{ flex: 1 }}>
            <Text style={estilos.precisoTitulo}>Preciso de uma máquina ou serviço</Text>
            <Text style={estilos.precisoSub}>Conte o que precisa e quem tem responde com um valor.</Text>
          </View>
          <Text style={estilos.precisoSeta}>›</Text>
        </Pressable>}

        <View style={estilos.atalhos}>
          {precisa && <Pressable accessibilityRole="button" onPress={() => router.push('/estrada')} style={({ pressed }) => [estilos.atalho, pressed && { opacity: 0.85 }]}>
            <Icone nome="rota" cor={cor.verde} t={20} />
            <View style={{ flex: 1 }}><Text style={estilos.atalhoTexto}>Na Estrada</Text><Text style={estilos.atalhoSub}>{oferece ? 'Publique sua rota' : 'Avisos de motoristas'}</Text></View>
          </Pressable>}
          {precisa && <Pressable accessibilityRole="button" onPress={() => router.push('/cargas')} style={({ pressed }) => [estilos.atalho, pressed && { opacity: 0.85 }]}>
            <Icone nome="fretes" cor={cor.verde} t={20} />
            <View style={{ flex: 1 }}><Text style={estilos.atalhoTexto}>Minhas cargas</Text><Text style={estilos.atalhoSub}>Receba ofertas</Text></View>
          </Pressable>}
        </View>

        {rotaDestaque && (<>
          <View style={estilos.secaoLinha}>
            <Text style={estilos.tituloSecao}>Na estrada agora</Text>
            <Pressable onPress={() => router.push('/estrada')} accessibilityRole="button" hitSlop={8}><Text style={estilos.verTodos}>Ver todos</Text></Pressable>
          </View>
          <Pressable onPress={() => router.push('/estrada')} accessibilityRole="button" style={({ pressed }) => [estilos.cartaoRota, pressed && { opacity: 0.9 }]}>
            <View>
              <FotoAnuncio url={rotaDestaque.foto} categoria="fretes" largura={LARGURA_CARTAO} altura={120} raio={0} />
              <View style={estilos.selaRota}><Icone nome="rota" cor={cor.dourado} t={13} /><Text style={estilos.selaRotaTexto} numberOfLines={1}>{rotaDestaque.origem.split(' - ')[0]} → {rotaDestaque.destino.split(' - ')[0]}</Text></View>
            </View>
            <View style={estilos.rotaRodape}>
              <View style={estilos.rotaAvatar}><Text style={estilos.rotaAvatarLetra}>{(rotaDestaque.motorista?.linha ?? 'M')[0]}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={estilos.rotaNome} numberOfLines={1}>{rotaDestaque.motorista?.linha?.split(' — ')[0]} · {rotaDestaque.veiculo?.marcaModelo ?? 'Veículo'}</Text>
                <Text style={estilos.rotaSub}>Sai {dataCurta(rotaDestaque.saida)} · aceita desvio de {rotaDestaque.desvioKm} km</Text>
              </View>
              {rotaDestaque.motorista?.nota != null ? <Text style={estilos.rotaNota}>★ {String(rotaDestaque.motorista.nota).replace('.', ',')}</Text> : null}
            </View>
          </Pressable>
        </>)}

        {erro ? <View style={{ padding: 16 }}><Text style={{ color: cor.erro, fontFamily: fonte.normal, fontSize: 13 }}>{erro}</Text></View> : null}
      </ScrollView>
    </View>
  );
}

const LARGURA_CARTAO = Math.min(Dimensions.get('window').width - 40, 560);

const estilos = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 64, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden', backgroundColor: cor.dourado },
  marcaLinha: { flexDirection: 'row', alignItems: 'center', marginBottom: 26 },
  marcaSinal: { width: 36, height: 36, borderRadius: 11, backgroundColor: cor.ouro, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  marcaLetra: { color: '#2B2209', fontFamily: fonte.tituloForte, fontSize: 20 },
  marca: { color: '#FFFFFF', fontFamily: fonte.forte, fontSize: 13, letterSpacing: 2.2 },
  perfil: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' },
  contador: { position: 'absolute', top: 8, right: 9, minWidth: 10, height: 10, borderRadius: 5, backgroundColor: cor.ouro },
  contadorTexto: { fontSize: 0 },
  saudacao: { fontSize: 32, lineHeight: 36, color: '#FFFFFF', fontFamily: fonte.titulo, letterSpacing: -0.5 },
  sublinha: { fontSize: 14, color: 'rgba(255,255,255,0.78)', fontFamily: fonte.normal, marginTop: 10 },
  pesquisa: { minHeight: 56, marginTop: -28, marginHorizontal: 20, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 16, ...sombra.forte },
  pesquisaTexto: { flex: 1, color: cor.textoApagado, fontFamily: fonte.normal, fontSize: 14 },
  convite: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, marginHorizontal: 20, padding: 14, borderRadius: 18, backgroundColor: cor.ouroClaro, borderWidth: 1, borderColor: cor.ouro },
  conviteTitulo: { fontFamily: fonte.forte, fontSize: 14, color: cor.ouroEscuro },
  conviteSub: { fontFamily: fonte.normal, fontSize: 12, lineHeight: 17, color: cor.ouroEscuro, marginTop: 2 },
  conviteSeta: { fontFamily: fonte.forte, fontSize: 24, color: cor.ouroEscuro },
  guiaGrande: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginHorizontal: 20, padding: 20, borderRadius: 22, backgroundColor: cor.dourado, ...sombra.forte },
  guiaIcone: { width: 60, height: 60, borderRadius: 18, backgroundColor: cor.ouro, alignItems: 'center', justifyContent: 'center' },
  guiaTitulo: { fontFamily: fonte.titulo, fontSize: 24, color: '#FFFFFF', letterSpacing: -0.3 },
  guiaSub: { fontFamily: fonte.normal, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
  guiaChamada: { fontFamily: fonte.forte, fontSize: 14, color: cor.ouro, marginTop: 10 },
  segmentos: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 18, paddingHorizontal: 20 },
  segmento: { flexGrow: 1, flexBasis: '44%', minHeight: 138, padding: 16, backgroundColor: cor.folha, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, ...sombra.suave },
  segmentoIcone: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  segmentoNome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto, marginTop: 14 },
  segmentoResumo: { fontFamily: fonte.normal, fontSize: 12, lineHeight: 17, color: cor.textoApagado, marginTop: 4 },
  precisoCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, marginHorizontal: 20, padding: 16, borderRadius: 18, backgroundColor: cor.dourado },
  precisoTitulo: { fontFamily: fonte.forte, fontSize: 15, color: '#FFFFFF' },
  precisoSub: { fontFamily: fonte.normal, fontSize: 12, lineHeight: 17, color: 'rgba(255,255,255,0.8)', marginTop: 3 },
  precisoSeta: { fontFamily: fonte.forte, fontSize: 26, color: cor.ouro },
  atalhos: { flexDirection: 'row', gap: 12, marginTop: 12, paddingHorizontal: 20 },
  atalho: { flex: 1, minHeight: 60, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, backgroundColor: cor.verdeClaro, flexDirection: 'row', alignItems: 'center', gap: 10 },
  atalhoTexto: { fontFamily: fonte.forte, fontSize: 13, color: cor.dourado },
  atalhoSub: { fontFamily: fonte.normal, fontSize: 11, color: cor.textoSuave, marginTop: 1 },
  secaoLinha: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 26, marginBottom: 12 },
  tituloSecao: { color: cor.texto, fontFamily: fonte.titulo, fontSize: 21, letterSpacing: -0.3 },
  verTodos: { color: cor.dourado, fontFamily: fonte.forte, fontSize: 13 },
  cartaoRota: { marginHorizontal: 20, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, overflow: 'hidden', ...sombra.suave },
  selaRota: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, maxWidth: '80%' },
  selaRotaTexto: { fontFamily: fonte.forte, fontSize: 12, color: cor.dourado },
  rotaRodape: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  rotaAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: cor.verdeClaro, alignItems: 'center', justifyContent: 'center' },
  rotaAvatarLetra: { fontFamily: fonte.tituloForte, fontSize: 17, color: cor.dourado },
  rotaNome: { fontFamily: fonte.forte, fontSize: 13, color: cor.texto },
  rotaSub: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, marginTop: 2 },
  rotaNota: { fontFamily: fonte.forte, fontSize: 13, color: cor.ouro },
});
