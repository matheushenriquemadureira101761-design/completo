import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePerfil } from './ExigePerfil';
import { abrirSuporte } from './Assinar';
import { obterToken } from '../servicos/sessao';
import { iniciarAjudante } from '../servicos/ajudante';
import { cor, fonte, raio } from '../tema';

// Botão pequeno de ajuda no cabeçalho (no alto da tela, onde se toca menos sem querer).
// Abre uma lista de "Quero..." para a pessoa se achar, e a opção de ver o passo a passo de novo.
const DO_OFERECE = [
  { texto: 'Quero achar uma empresa perto de mim', ir: '/guia' },
  { texto: 'Quero publicar minha rota', ir: '/estrada' },
  { texto: 'Quero cadastrar meu veículo', ir: '/veiculo/novo' },
  { texto: 'Quero fazer um anúncio', ir: '/anunciar' },
  { texto: 'Quero ver pedidos de clientes', ir: '/oportunidades' },
];
const DO_PRECISA = [
  { texto: 'Quero pedir um frete, máquina ou serviço', ir: '/preciso' },
  { texto: 'Quero ser avisado quando passar um motorista', ir: '/estrada' },
  { texto: 'Quero procurar um anúncio', ir: '/buscar' },
];
const COMUM = [
  { texto: 'Quero ver minhas conversas', ir: '/conversas' },
  { texto: 'Quero ver meus pedidos e negócios', ir: '/meus-negocios' },
  { texto: 'Quero mudar o tamanho das letras', ir: '/conta' },
];

export default function BotaoAjuda({ estilo }) {
  const insets = useSafeAreaInsets();
  const perfil = usePerfil();
  const [logado, setLogado] = useState(false);
  const [aberto, setAberto] = useState(false);
  useEffect(() => { obterToken().then((t) => setLogado(Boolean(t))).catch(() => setLogado(false)); }, []);
  if (!logado) return null;

  const itens = [...(perfil.oferece ? DO_OFERECE : []), ...(perfil.precisa ? DO_PRECISA : []), ...COMUM];
  const ir = (destino) => { setAberto(false); router.push(destino); };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Ajuda" onPress={() => setAberto(true)} style={[estilos.botao, estilo]}>
        <Text style={estilos.botaoTexto}>?</Text>
      </Pressable>
      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <View style={estilos.fundo}>
          <View style={[estilos.painel, { marginTop: insets.top + 12 }]}>
            <Text style={estilos.titulo}>Como posso ajudar?</Text>
            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => { setAberto(false); iniciarAjudante(); router.push('/inicio'); }} style={[estilos.linha, estilos.destaque]}>
                <Text style={[estilos.linhaTexto, { color: '#FFFFFF' }]}>Ver o passo a passo de novo</Text>
              </Pressable>
              {itens.map((i) => (
                <Pressable key={i.texto} accessibilityRole="button" onPress={() => ir(i.ir)} style={estilos.linha}>
                  <Text style={estilos.linhaTexto}>{i.texto}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={() => { setAberto(false); router.push('/reportar'); }} style={estilos.linha}>
                <Text style={estilos.linhaTexto}>Reportar um problema</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setAberto(false); abrirSuporte(); }} style={estilos.linha}>
                <Text style={estilos.linhaTexto}>Falar com o suporte</Text>
              </Pressable>
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={() => setAberto(false)} style={estilos.fechar}>
              <Text style={estilos.fecharTexto}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const estilos = StyleSheet.create({
  botao: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  botaoTexto: { fontFamily: fonte.titulo, fontSize: 19, color: '#1F2328' },
  fundo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 14 },
  painel: { gap: 12, padding: 16, borderRadius: raio.cartao, backgroundColor: '#FFFFFF', width: '100%', maxWidth: 520, alignSelf: 'center' },
  titulo: { fontFamily: fonte.titulo, fontSize: 22, color: cor.texto },
  linha: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha },
  destaque: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  linhaTexto: { fontFamily: fonte.forte, fontSize: 16, color: cor.texto },
  fechar: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  fecharTexto: { fontFamily: fonte.forte, fontSize: 15, color: cor.textoSuave, textDecorationLine: 'underline' },
});
