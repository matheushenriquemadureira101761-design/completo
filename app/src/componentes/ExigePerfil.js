import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { View, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Botao, Mensagem } from './ui';
import { api } from '../servicos/api';
import { obterToken } from '../servicos/sessao';
import { definirPerfilAtual } from '../servicos/perfilAtual';
import { cor, fonte, raio } from '../tema';

// Cada pessoa escolhe no cadastro o que faz: oferece serviço/transporte, precisa de serviço/frete, ou os dois.
// Telas que só fazem sentido para um dos lados mostram um aviso claro, com um toque para acrescentar o outro perfil.
const TEXTOS = {
  oferece: { titulo: 'Esta área é para quem oferece serviço', texto: 'Aqui motoristas, empresas e prestadores publicam rotas, veículos e anúncios. Seu perfil hoje é de quem precisa de serviço.', botao: 'Eu também ofereço serviço' },
  precisa: { titulo: 'Esta área é para quem precisa de serviço', texto: 'Aqui você pede frete, máquina ou serviço e recebe respostas com valor. Seu perfil hoje é de quem oferece serviço.', botao: 'Eu também preciso de serviço' },
};

/** Perfil da conta. Visitante (sem conta) pode olhar tudo; o cadastro pede a escolha depois. */
export function usePerfil() {
  const [p, setP] = useState({ carregado: false, oferece: true, precisa: true, pro: false });
  const carregar = useCallback(async () => {
    if (!(await obterToken())) { setP({ carregado: true, oferece: true, precisa: true, pro: false }); return; }
    try {
      const r = await api('/me');
      const novo = { oferece: Boolean(r?.usuario?.fornecedor), precisa: Boolean(r?.usuario?.contratante) };
      definirPerfilAtual(novo);
      setP({ carregado: true, ...novo, pro: r?.plano === 'pro' });
    } catch { setP({ carregado: true, oferece: true, precisa: true, pro: false }); }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));
  return { ...p, recarregar: carregar };
}

export async function trocarPerfil(perfil) {
  const r = await api('/me/papel', { metodo: 'POST', corpo: { perfil } });
  definirPerfilAtual({ oferece: Boolean(r.fornecedor), precisa: Boolean(r.contratante) });
  return r;
}

/** Mostra o conteúdo só para quem tem o perfil; os outros veem o aviso. */
export default function ExigePerfil({ lado, perfil, children }) {
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  if (!perfil.carregado) return null;
  if (perfil[lado]) return children;
  const t = TEXTOS[lado];
  // Quem não é Pró só pode ficar com um lado: troca de lado ou conhece o Plano Pró. Quem é Pró acrescenta o outro lado.
  async function acrescentar() {
    setEnviando(true); setErro(null);
    try { await trocarPerfil(perfil.pro ? 'ambos' : lado); await perfil.recarregar(); } catch (e) { setErro(e.message); } finally { setEnviando(false); }
  }
  return (
    <View style={{ gap: 10, padding: 16, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda }}>
      <Text style={{ fontFamily: fonte.forte, fontSize: 16, color: cor.texto }}>{t.titulo}</Text>
      <Text style={{ fontFamily: fonte.normal, fontSize: 14, lineHeight: 20, color: cor.textoSuave }}>{t.texto}</Text>
      {erro && <Mensagem>{erro}</Mensagem>}
      {perfil.pro
        ? <Botao tipo="contorno" titulo={t.botao} aoTocar={acrescentar} carregando={enviando} />
        : (<>
          <Text style={{ fontFamily: fonte.normal, fontSize: 14, lineHeight: 20, color: cor.textoSuave }}>Ter os dois lados ao mesmo tempo é do Plano Pró, para empresas que oferecem e também contratam.</Text>
          <Botao tipo="contorno" titulo={lado === 'oferece' ? 'Mudar meu perfil para quem oferece' : 'Mudar meu perfil para quem precisa'} aoTocar={acrescentar} carregando={enviando} />
          <Botao tipo="link" titulo="Conhecer o Plano Pró" aoTocar={() => router.push('/planos')} />
        </>)}
    </View>
  );
}
