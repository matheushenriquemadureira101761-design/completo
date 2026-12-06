import { useState } from 'react';
import { View, Text, Linking, Platform, Alert } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { Botao, Cartao, Mensagem } from './ui';
import { assinarPelaLoja, restaurarCompra } from '../servicos/loja';
import { cor, fonte } from '../tema';

// O canal de suporte vem das variáveis do build (EXPO_PUBLIC_WHATSAPP_SUPORTE, só números com DDI e DDD; EXPO_PUBLIC_EMAIL_SUPORTE).
// As lojas exigem um contato de suporte que funcione: se nada foi configurado, o botão avisa em vez de ficar parado.
const SUPORTE = (process.env.EXPO_PUBLIC_WHATSAPP_SUPORTE || '').replace(/\D/g, '');
const EMAIL_SUPORTE = process.env.EXPO_PUBLIC_EMAIL_SUPORTE || '';
export function abrirSuporte() {
  if (SUPORTE) return Linking.openURL(`https://wa.me/${SUPORTE}`);
  if (EMAIL_SUPORTE) return Linking.openURL(`mailto:${EMAIL_SUPORTE}`);
  Alert.alert('Suporte', 'O canal de suporte ainda não está configurado nesta versão do aplicativo.');
  return undefined;
}

/** Botão de assinar pela loja + informações que a Apple exige junto da compra (preço, renovação, cancelamento, termos). */
export function BlocoAssinar({ valor = '44,90', plano = 'basico' }) {
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [restaurando, setRestaurando] = useState(false);
  async function restaurar() {
    setErro(null); setAviso(null); setRestaurando(true);
    try {
      const s = await restaurarCompra();
      if (s) router.replace('/assinatura-ativa');
      else setAviso(`Não encontramos assinatura ativa nesta conta da ${Platform.OS === 'ios' ? 'App Store' : 'Google Play'}.`);
    } catch (e) { setErro(e.message); } finally { setRestaurando(false); }
  }
  async function assinar() {
    setErro(null); setCarregando(true);
    try {
      const s = await assinarPelaLoja(plano);
      if (s) router.replace('/assinatura-ativa');
    } catch (e) { setErro(e.message); } finally { setCarregando(false); }
  }
  return (
    <View style={{ gap: 10 }}>
      <Botao titulo={`Assinar por R$ ${valor}/mês`} aoTocar={assinar} carregando={carregando} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {aviso && <Text style={{ fontFamily: fonte.media, fontSize: 13, lineHeight: 19, color: cor.textoSuave, textAlign: 'center' }}>{aviso}</Text>}
      <Botao tipo="link" titulo="Já assinei: restaurar compra" aoTocar={restaurar} carregando={restaurando} />
      <Text style={{ fontFamily: fonte.normal, fontSize: 12, lineHeight: 18, color: cor.textoApagado, textAlign: 'center' }}>
        Assinatura mensal de R$ {valor}, paga pela sua conta da {Platform.OS === 'ios' ? 'App Store' : 'Google Play'}. Renova sozinha todo mês até você cancelar, o que pode ser feito a qualquer momento nas configurações da loja. Ao assinar, você concorda com os{' '}
        <Text style={{ fontFamily: fonte.forte, color: cor.dourado }} onPress={() => router.push('/termos')}>Termos de Uso</Text> e a{' '}
        <Text style={{ fontFamily: fonte.forte, color: cor.dourado }} onPress={() => router.push('/termos')}>Política de Privacidade</Text>.
      </Text>
    </View>
  );
}

function Item({ children }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={cor.ok} strokeWidth={3} style={{ marginTop: 3 }}><Path d="M20 6L9 17l-5-5" /></Svg>
      <Text style={{ flex: 1, fontFamily: fonte.normal, fontSize: 15, lineHeight: 22, color: cor.textoSuave }}>{children}</Text>
    </View>
  );
}

export function ResumoRegras({ valor = '44,90' }) {
  return (
    <Cartao>
      <Text style={{ fontFamily: fonte.titulo, fontSize: 18, color: cor.texto }} accessibilityRole="header">Resumo das regras</Text>
      <Item>Assinatura de R$ {valor} por mês, o mesmo valor para quem contrata e para quem oferece serviços.</Item>
      <Item>Renova todo mês, no mesmo dia em que você assinou.</Item>
      <Item>Você cancela quando quiser, sem multa.</Item>
      <Item>Nos 7 primeiros dias depois do primeiro pagamento, você pode pedir o valor de volta.</Item>
      <Item>Se a assinatura acabar, você volta ao plano Gratuito. Seus anúncios, contatos e histórico ficam guardados. Nada é apagado.</Item>
    </Cartao>
  );
}
