import { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import MapaGuia from '../componentes/MapaGuia';
import { Botao, Campo, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { exigirConta } from '../servicos/gate';
import { cor, fonte, raio, sombra } from '../tema';

// Guia da região: empresas e serviços do campo cadastrados pela equipe da AGROVINC a partir de informação comercial pública.
// É só consulta: a AGROVINC não contata essas empresas, não dá nota e não diz que são parceiras. A própria empresa pode pedir para
// reivindicar, corrigir ou remover o cadastro.
function Chip({ texto, ativo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="button" accessibilityState={{ selected: ativo }}
      style={[estilos.chip, ativo ? { backgroundColor: cor.dourado, borderColor: cor.dourado } : { backgroundColor: cor.folha, borderColor: cor.borda }]}>
      <Text style={{ fontFamily: fonte.forte, fontSize: 13, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{texto}</Text>
    </Pressable>
  );
}

function CartaoEmpresa({ e }) {
  const [aberto, setAberto] = useState(null); // 'minha' | 'corrigir' | 'remover'
  const [mensagem, setMensagem] = useState('');
  const [aviso, setAviso] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    if (!(await exigirConta('fazer este pedido'))) return;
    setEnviando(true); setAviso(null);
    try {
      await api(`/guia/${e.id}/pedido`, { metodo: 'POST', corpo: { tipo: aberto, mensagem } });
      setAviso({ tipo: 'ok', texto: 'Pedido enviado. A equipe da AGROVINC vai analisar.' }); setAberto(null); setMensagem('');
    } catch (x) { setAviso({ tipo: 'erro', texto: x.message }); } finally { setEnviando(false); }
  }

  return (
    <View style={estilos.cartao}>
      <Text style={estilos.nome}>{e.nome}</Text>
      <Text style={estilos.tipo}>{e.tipoNome} · {e.cidade}-{e.uf}</Text>
      {e.servicos ? <Text style={estilos.texto}>{e.servicos}</Text> : null}
      {e.endereco ? <Text style={estilos.apagado}>{e.endereco}</Text> : null}
      <View style={estilos.selo}><Text style={estilos.seloTexto}>Encontrada na região · dados públicos</Text></View>
      {e.site ? <Botao tipo="contorno" titulo="Abrir o site da empresa" aoTocar={() => Linking.openURL(e.site)} /> : null}
      {e.telefone ? <Botao tipo="contorno" titulo={`Ligar · ${e.telefoneBR}`} aoTocar={() => Linking.openURL(`tel:${e.telefone}`)} /> : null}
      <View style={estilos.linhaLinks}>
        <Pressable onPress={() => setAberto(aberto === 'minha' ? null : 'minha')} accessibilityRole="button" hitSlop={6}><Text style={estilos.link}>É minha empresa</Text></Pressable>
        <Pressable onPress={() => setAberto(aberto === 'corrigir' ? null : 'corrigir')} accessibilityRole="button" hitSlop={6}><Text style={estilos.link}>Corrigir</Text></Pressable>
        <Pressable onPress={() => setAberto(aberto === 'remover' ? null : 'remover')} accessibilityRole="button" hitSlop={6}><Text style={estilos.link}>Remover</Text></Pressable>
      </View>
      {aberto && (
        <View style={{ gap: 10 }}>
          <Campo rotulo={aberto === 'minha' ? 'Como a equipe fala com você?' : aberto === 'corrigir' ? 'O que está errado?' : 'Quer dizer o motivo? (opcional)'}
            value={mensagem} onChangeText={setMensagem} multiline maxLength={500} placeholder={aberto === 'minha' ? 'Seu nome e um telefone' : ''} />
          <Botao titulo="Enviar pedido" aoTocar={enviar} carregando={enviando} />
        </View>
      )}
      {aviso && <Mensagem tipo={aviso.tipo}>{aviso.texto}</Mensagem>}
    </View>
  );
}

export default function Guia() {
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
      {dados?.itens.map((e) => <CartaoEmpresa key={e.id} e={e} />)}
      {dados?.itens.length > 0 && <Texto suave centro>Empresas encontradas na região pela AGROVINC, a partir de informações públicas. Dados do OpenStreetMap (© colaboradores) e de pesquisa pública. Antes de fechar negócio, confirme os detalhes direto com a empresa.</Texto>}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  cartao: { padding: 16, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 8, ...sombra.suave },
  nome: { fontFamily: fonte.forte, fontSize: 16, color: cor.texto },
  tipo: { fontFamily: fonte.media, fontSize: 13, color: cor.verde },
  texto: { fontFamily: fonte.normal, fontSize: 14, color: cor.textoSuave, lineHeight: 20 },
  apagado: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado },
  selo: { alignSelf: 'flex-start', backgroundColor: cor.aviso, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  seloTexto: { fontFamily: fonte.media, fontSize: 11, color: cor.textoSuave },
  linhaLinks: { flexDirection: 'row', gap: 18, flexWrap: 'wrap', marginTop: 2 },
  link: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde, textDecorationLine: 'underline' },
});
