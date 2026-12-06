import { useState } from 'react';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Texto } from '../componentes/ui';
import { CampoCidade } from '../componentes/BuscaRota';
import { entrarComoVisitante, guardarCidadeVisitante } from '../servicos/sessao';

/** Primeiro passo de quem explora sem conta: em que cidade a pessoa está (para mostrar o que tem perto). */
export default function EscolherCidade() {
  const [cidade, setCidade] = useState(null);
  const [busca, setBusca] = useState('');
  async function seguir() {
    await guardarCidadeVisitante(cidade);
    await entrarComoVisitante();
    router.replace('/(abas)/inicio');
  }
  return (
    <Tela titulo="Onde você está?" subtitulo="Assim mostramos o que tem perto de você">
      <CampoCidade rotulo="Sua cidade" cidade={cidade} aoDefinir={setCidade} texto={busca} aoDigitar={setBusca} />
      <Texto suave style={{ fontSize: 13 }}>Você pode olhar tudo sem criar conta. A conta só é pedida para conversar, pedir orçamento ou anunciar.</Texto>
      <Botao titulo="Ver o que tem perto" aoTocar={seguir} desligado={!cidade} />
      <Botao tipo="link" titulo="Já tenho conta · Entrar" aoTocar={() => router.push('/entrar-senha')} />
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
    </Tela>
  );
}
