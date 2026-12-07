import { useState } from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Texto, Titulo } from '../componentes/ui';
import { enviarRelato, lerUltimoErro } from '../servicos/relato';
import { cor, fonte, raio } from '../tema';

// Falar com a equipe / reportar um problema. Se a pessoa acabou de ver um erro, o número dele já vai junto.
export default function Reportar() {
  const erro = lerUltimoErro();
  const recente = erro && Date.now() - erro.quando < 30 * 60 * 1000 ? erro : null;
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState(null);
  const [falha, setFalha] = useState(null);

  async function enviar() {
    setFalha(null); setEnviando(true);
    try { const r = await enviarRelato({ erro: recente, descricao: texto }); setFeito(r?.protocolo ?? true); } catch (e) { setFalha(e.message); } finally { setEnviando(false); }
  }

  if (feito) {
    return (
      <Tela compacto titulo="Falar com a equipe" subtitulo={null}>
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
          <Titulo>Recebemos, obrigado!</Titulo>
          <Texto centro>Nossa equipe vai ler e, se precisar, entra em contato.{typeof feito === 'number' ? ` Seu protocolo é o número ${feito}.` : ''}</Texto>
          <Botao titulo="Voltar" aoTocar={() => router.back()} />
        </View>
      </Tela>
    );
  }
  return (
    <Tela compacto titulo="Falar com a equipe" subtitulo="Conte um problema ou mande uma dúvida">
      {recente ? (
        <View style={{ padding: 14, borderRadius: raio.cartao, backgroundColor: cor.verdeClaro, borderWidth: 1, borderColor: cor.borda, gap: 4 }}>
          <Text style={{ fontFamily: fonte.forte, fontSize: 15, color: cor.texto }}>Último erro que apareceu: nº {recente.numero}</Text>
          <Text style={{ fontFamily: fonte.normal, fontSize: 13, lineHeight: 19, color: cor.textoSuave }}>{recente.mensagem}. Ele vai junto com a sua mensagem.</Text>
        </View>
      ) : null}
      <Campo rotulo="O que aconteceu?" placeholder="Ex.: toquei em Publicar e deu erro." multiline maxLength={800} value={texto} onChangeText={setTexto} style={{ minHeight: 120, textAlignVertical: 'top' }} />
      {falha ? <Mensagem>{falha}</Mensagem> : null}
      <Botao titulo="Enviar para a equipe" aoTocar={enviar} carregando={enviando} desligado={!recente && texto.trim().length < 5} />
      <Texto suave style={{ fontSize: 12 }}>Mandamos junto o número do erro, a tela e o tipo de aparelho. Não mandamos suas senhas nem conversas.</Texto>
    </Tela>
  );
}
