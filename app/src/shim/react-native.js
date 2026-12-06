// Tudo do react-native, mas com Text e TextInput que respeitam o "tamanho das letras" do app (Conta > Tamanho das letras).
import { Text as TextoBase, TextInput as CampoBase, StyleSheet, Alert as AvisoBase } from 'react-native';
import { forwardRef } from 'react';
import { useEscala } from '../servicos/letras';
import { trocar, trocarFilhos } from '../servicos/textos';

export * from 'react-native';

function escalar(style, escala) {
  if (escala === 1) return style;
  const s = StyleSheet.flatten(style);
  if (!s || typeof s.fontSize !== 'number') return style;
  return { ...s, fontSize: Math.round(s.fontSize * escala), ...(typeof s.lineHeight === 'number' ? { lineHeight: Math.round(s.lineHeight * escala) } : {}) };
}

export const Text = forwardRef(function Text({ style, children, ...resto }, ref) {
  const escala = useEscala();
  // Texto sem tamanho próprio (16 padrão) também cresce.
  const base = escala !== 1 && !(StyleSheet.flatten(style)?.fontSize) ? [{ fontSize: 14 }, style] : style;
  return <TextoBase ref={ref} style={escalar(base, escala)} {...resto}>{trocarFilhos(children)}</TextoBase>;
});

export const TextInput = forwardRef(function TextInput({ style, placeholder, ...resto }, ref) {
  const escala = useEscala();
  return <CampoBase ref={ref} style={escalar(style, escala)} placeholder={trocar(placeholder)} {...resto} />;
});

// Avisos do sistema (Alert) também respeitam os textos trocados pela equipe.
export const Alert = {
  ...AvisoBase,
  alert: (titulo, mensagem, botoes, opcoes) => AvisoBase.alert(trocar(titulo), trocar(mensagem), botoes?.map((b) => (b && typeof b.text === 'string' ? { ...b, text: trocar(b.text) } : b)), opcoes),
};
