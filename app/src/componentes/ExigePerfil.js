import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { api } from '../servicos/api';
import { obterToken, lerPerfilVisitante } from '../servicos/sessao';
import { definirPerfilAtual } from '../servicos/perfilAtual';

// Cada pessoa escolhe no cadastro o que faz: oferece serviço/transporte ou precisa de serviço/frete.

/** Perfil da conta. Visitante (sem conta) pode olhar tudo; o cadastro pede a escolha depois. */
export function usePerfil() {
  const [p, setP] = useState({ carregado: false, oferece: true, precisa: true, pro: false });
  const carregar = useCallback(async () => {
    if (!(await obterToken())) {
      const v = await lerPerfilVisitante(); // visitante: vale o que ele disse que vai fazer
      setP({ carregado: true, oferece: v ? v.perfil === 'oferece' : true, precisa: v ? v.perfil === 'precisa' : true, pro: false }); return;
    }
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

/**
 * Mostra o conteúdo só para quem tem o perfil. Quem é do outro lado NÃO vê nada (nem aviso): a área simplesmente não existe para ele.
 * Com "sair", a tela inteira é do outro lado e a pessoa volta para o Início sem ver nada.
 * Plano Pró (ter os dois lados): a decidir depois; por enquanto não há nenhuma oferta de acrescentar o outro lado aqui.
 */
export default function ExigePerfil({ lado, perfil, sair, children }) {
  const fora = perfil.carregado && !perfil[lado];
  useEffect(() => { if (fora && sair) router.replace('/inicio'); }, [fora, sair]);
  if (!perfil.carregado || fora) return null;
  return children;
}
