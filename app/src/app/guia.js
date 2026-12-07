import { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, Pressable, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import MapaGuia from '../componentes/MapaGuia';
import { Botao, Campo, Mensagem, Texto } from '../componentes/ui';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { api } from '../servicos/api';
import { cor, fonte, raio, sombra } from '../tema';

// Guia da região: empresas e serviços do campo cadastrados pela equipe da AGROVINC a partir de informação comercial pública.
// É só consulta: a AGROVINC não contata essas empresas, não dá nota e não diz que são parceiras. Só a equipe, pelo painel, corrige ou remove.
// Contato (WhatsApp, e-mail, telefone): só no plano Básico em diante (o servidor decide e nem envia o número aos demais).
function Chip({ texto, ativo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="button" accessibilityState={{ selected: ativo }}
      style={[estilos.chip, ativo ? { backgroundColor: cor.dourado, borderColor: cor.dourado } : { backgroundColor: cor.folha, borderColor: cor.borda }]}>
      <Text style={{ fontFamily: fonte.forte, fontSize: 13, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{texto}</Text>
    </Pressable>
  );
}

// Endereço para abrir no aplicativo de mapas do celular (Google Maps ou o que a pessoa usa); no navegador abre o Google Maps.
function urlDoMapa(e) {
  const q = Number.isFinite(e.lat) && Number.isFinite(e.lng) ? `${e.lat},${e.lng}` : encodeURIComponent(`${e.nome} ${e.endereco ?? ''} ${e.cidade} ${e.uf}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function CartaoEmpresa({ e, telefoneLiberado }) {
  const [fotoFalhou, setFotoFalhou] = useState(false);
  return (
    <View style={estilos.cartao}>
      {e.foto && !fotoFalhou ? <Image source={{ uri: e.foto }} style={estilos.foto} resizeMode="cover" accessibilityLabel={`Foto de ${e.nome}`} onError={() => setFotoFalhou(true)} /> : null}
      <View style={estilos.cabeca}>
        <View style={estilos.inicial}><Text style={estilos.inicialTexto}>{String(e.nome).trim().charAt(0).toUpperCase()}</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={estilos.nome}>{e.nome}</Text>
          <Text style={estilos.tipo}>{e.tipoNome}</Text>
        </View>
      </View>
      <Text style={estilos.local}>{e.cidade}-{e.uf}{e.endereco ? ` · ${e.endereco}` : ''}</Text>
      {e.servicos ? <Text style={estilos.texto}>{e.servicos}</Text> : null}
      <View style={estilos.botoes}>
        <Botao tipo="contorno" titulo="Ver no mapa" aoTocar={() => Linking.openURL(urlDoMapa(e))} />
        {e.site ? <Botao tipo="contorno" titulo="Abrir o site" aoTocar={() => Linking.openURL(e.site)} /> : null}
        {e.whatsapp ? <Botao titulo="Chamar no WhatsApp" aoTocar={() => Linking.openURL(`https://wa.me/${e.whatsapp}`)} /> : null}
        {e.email ? <Botao tipo={e.whatsapp ? 'contorno' : undefined} titulo="Enviar e-mail" aoTocar={() => Linking.openURL(`mailto:${e.email}`)} /> : null}
        {e.telefone && !e.whatsapp ? <Text style={estilos.texto}>Telefone: {e.telefoneBR}</Text> : null}
        {!telefoneLiberado && e.temContato ? <Botao tipo="link" titulo="Ver o contato (plano Básico)" aoTocar={() => router.push('/planos')} /> : null}
      </View>
    </View>
  );
}

export default function Guia() {
  const perfil = usePerfil();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [tipo, setTipo] = useState('');
  const [q, setQ] = useState('');
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(async () => {
    setCarregando(true); setErro(null);
    try { setDados(await api(`/guia?${tipo ? `tipo=${tipo}&` : ''}q=${encodeURIComponent(q.trim())}`)); } catch (e) { setErro(e.message); } finally { setCarregando(false); }
  }, [tipo, q]);
  useEffect(() => { const t = setTimeout(carregar, q ? 350 : 0); return () => clearTimeout(t); }, [carregar, q]);

  return (
    <Tela compacto titulo="Guia da região" subtitulo="Empresas e serviços do campo perto de você">
      <ExigePerfil lado="oferece" perfil={perfil} sair>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      <Campo value={q} onChangeText={setQ} placeholder="Buscar: oficina, drone, avião, guincho…" accessibilityLabel="Buscar no guia" returnKeyType="search" />
      {dados && (
        <View style={estilos.chips}>
          <Chip texto="Todos" ativo={!tipo} aoTocar={() => setTipo('')} />
          {dados.tipos.map((t) => <Chip key={t.id} texto={t.nome} ativo={tipo === t.id} aoTocar={() => setTipo(t.id)} />)}
        </View>
      )}
      {erro && <Mensagem>{erro}</Mensagem>}
      {carregando && !dados && !erro && <ActivityIndicator color={cor.dourado} />}
      {dados?.itens.length === 0 && !carregando && <Texto centro>{q || tipo ? 'Nada encontrado com esse filtro.' : 'O guia ainda não tem empresas cadastradas.'}</Texto>}
      {dados?.itens.some((e) => Number.isFinite(e.lat)) && <MapaGuia itens={dados.itens} />}
      {dados?.itens.map((e) => <CartaoEmpresa key={e.id} e={e} telefoneLiberado={dados.telefoneLiberado} />)}
      {dados?.itens.length > 0 && <Texto suave centro>Empresas encontradas na região pela AGROVINC, a partir de informações públicas. Dados do OpenStreetMap (© colaboradores). Antes de fechar negócio, confirme os detalhes direto com a empresa. O contato das empresas (WhatsApp ou e-mail) aparece no plano Básico.</Texto>}
      </ExigePerfil>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  cartao: { padding: 16, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 10, ...sombra.suave },
  foto: { width: '100%', height: 150, borderRadius: 10, backgroundColor: cor.borda },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inicial: { width: 46, height: 46, borderRadius: 14, backgroundColor: cor.verde, alignItems: 'center', justifyContent: 'center' },
  inicialTexto: { fontFamily: fonte.titulo, fontSize: 22, color: '#FFFFFF' },
  nome: { fontFamily: fonte.forte, fontSize: 17, color: cor.texto },
  tipo: { fontFamily: fonte.media, fontSize: 13, color: cor.verde },
  local: { fontFamily: fonte.normal, fontSize: 14, color: cor.textoSuave },
  texto: { fontFamily: fonte.normal, fontSize: 14, color: cor.textoSuave, lineHeight: 20 },
  botoes: { gap: 8, marginTop: 2 },
});
