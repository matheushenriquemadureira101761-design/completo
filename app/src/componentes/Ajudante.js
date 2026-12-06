import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../servicos/api';
import { obterToken } from '../servicos/sessao';
import { useAjudante, iniciarAjudante, irParaPasso, fecharAjudante, terminarAjudante, montarPassos, TELAS_DO_AJUDANTE } from '../servicos/ajudante';
import { cor, fonte, raio, sombra } from '../tema';

const ABAS = ['/inicio', '/buscar', '/anunciar', '/pedidos', '/conta'];

/** Balão do ajudante por cima das telas + botão "?" para chamá-lo de novo. Montado uma vez, no layout principal. */
export default function Ajudante() {
  const caminho = usePathname();
  const insets = useSafeAreaInsets();
  const a = useAjudante();
  const [logado, setLogado] = useState(false);
  const [passos, setPassos] = useState(null);

  // Só aparece para quem tem conta, nas telas de uso (nunca no cadastro).
  useEffect(() => { obterToken().then((t) => setLogado(Boolean(t))).catch(() => setLogado(false)); }, [caminho]);
  const naTela = TELAS_DO_AJUDANTE.includes(caminho);

  // Monta os passos conforme o perfil e a idade da pessoa quando o guia começa.
  useEffect(() => {
    if (!logado || a.estado !== 'andando' || passos) return;
    api('/me').then((r) => {
      const u = r?.usuario;
      setPassos(montarPassos({ oferece: Boolean(u?.fornecedor), precisa: Boolean(u?.contratante), idade: u?.idade }));
    }).catch(() => {});
  }, [logado, a.estado, passos]);
  useEffect(() => { if (a.estado !== 'andando') setPassos(null); }, [a.estado]);

  // Se a pessoa chegou sozinha na tela do passo seguinte, o guia acompanha.
  const passo = passos?.[a.passo];
  const proximo = passos?.[a.passo + 1];
  useEffect(() => {
    if (a.estado === 'andando' && passo && proximo && caminho !== passo.onde && caminho === proximo.onde) irParaPasso(a.passo + 1);
  }, [caminho, a.estado, a.passo, passo, proximo]);

  if (!logado || !naTela) return null;
  const baixo = ABAS.includes(caminho) ? 84 : 16;

  if (a.estado !== 'andando') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel="Ajuda: me mostre como usar o app" onPress={iniciarAjudante}
        style={[estilos.interrogacao, { bottom: baixo + insets.bottom }]}>
        <Text style={estilos.interrogacaoTexto}>?</Text>
      </Pressable>
    );
  }
  if (!passo) return null;

  function avancar() {
    if (passo.fim) { terminarAjudante(); return; }
    irParaPasso(a.passo + 1);
    if (passo.ir && passo.ir !== caminho) router.push(passo.ir);
  }
  const fora = caminho !== passo.onde;
  return (
    <View pointerEvents="box-none" style={[estilos.area, { bottom: baixo + insets.bottom }]}>
      <View style={estilos.balao} accessibilityRole="alert">
        <Text style={estilos.contador}>Passo {a.passo + 1} de {passos.length}</Text>
        <Text style={estilos.texto}>{fora ? 'Vamos continuar de onde paramos?' : passo.texto}</Text>
        <Pressable accessibilityRole="button" onPress={fora ? () => router.push(passo.onde) : avancar} style={estilos.principal}>
          <Text style={estilos.principalTexto}>{fora ? 'Voltar ao guia' : passo.botao}</Text>
        </Pressable>
        <View style={estilos.linha}>
          {!fora && !passo.fim && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => irParaPasso(a.passo + 1)}><Text style={estilos.link}>Pular este passo</Text></Pressable>}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={fecharAjudante}><Text style={estilos.link}>Fechar o guia</Text></Pressable>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'absolute', left: 12, right: 12, alignItems: 'center', zIndex: 50 },
  balao: { width: '100%', maxWidth: 520, gap: 10, padding: 16, borderRadius: raio.cartao, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: cor.dourado, ...sombra.forte },
  contador: { fontFamily: fonte.forte, fontSize: 12, color: cor.dourado },
  texto: { fontFamily: fonte.media, fontSize: 17, lineHeight: 24, color: cor.texto },
  principal: { minHeight: 48, borderRadius: 14, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  principalTexto: { fontFamily: fonte.forte, fontSize: 16, color: '#FFFFFF' },
  linha: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  link: { fontFamily: fonte.forte, fontSize: 14, color: cor.textoSuave, textDecorationLine: 'underline' },
  interrogacao: { position: 'absolute', right: 14, width: 52, height: 52, borderRadius: 26, backgroundColor: cor.dourado, alignItems: 'center', justifyContent: 'center', zIndex: 50, ...sombra.forte },
  interrogacaoTexto: { fontFamily: fonte.titulo, fontSize: 26, color: '#FFFFFF' },
});
