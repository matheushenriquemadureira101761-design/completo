import { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Rotulo, Texto } from '../componentes/ui';
import { CampoCidade } from '../componentes/BuscaRota';
import { entrarComoVisitante, guardarCidadeVisitante, guardarPerfilVisitante } from '../servicos/sessao';
import { definirPerfilAtual } from '../servicos/perfilAtual';
import { cor, fonte } from '../tema';

const PERFIS = [
  { valor: 'oferece', titulo: 'Ofereço serviço ou transporte', sub: 'Sou motorista, empresa ou prestador.' },
  { valor: 'precisa', titulo: 'Preciso de serviço ou frete', sub: 'Quero contratar frete, máquina ou serviço.' },
];

/** Primeiro passo de quem explora sem conta: cidade, o que vai fazer no app e idade. Isso leva a pessoa às telas certas. */
export default function EscolherCidade() {
  const [cidade, setCidade] = useState(null);
  const [busca, setBusca] = useState('');
  const [perfil, setPerfil] = useState(null);
  const [idade, setIdade] = useState('');
  const anos = Number(idade);
  const idadeOk = Number.isInteger(anos) && anos >= 18 && anos <= 120;
  const erroIdade = idade && !idadeOk ? (anos > 0 && anos < 18 ? 'O AGROVINC é para maiores de 18 anos.' : 'Digite só números, por exemplo 45.') : null;
  async function seguir() {
    await guardarCidadeVisitante(cidade);
    await guardarPerfilVisitante({ perfil, idade: anos });
    await entrarComoVisitante();
    definirPerfilAtual({ oferece: perfil === 'oferece', precisa: perfil === 'precisa' });
    router.replace('/(abas)/inicio');
  }
  return (
    <Tela titulo="Vamos começar" subtitulo="Assim mostramos só o que serve para você">
      <CampoCidade rotulo="Sua cidade" cidade={cidade} aoDefinir={setCidade} texto={busca} aoDigitar={setBusca} />
      <View style={{ gap: 8 }}>
        <Rotulo>O que você vai fazer no app?</Rotulo>
        {PERFIS.map((p) => (
          <Pressable key={p.valor} onPress={() => setPerfil(p.valor)} accessibilityRole="radio" accessibilityState={{ checked: perfil === p.valor }}
            style={[estilos.perfil, perfil === p.valor && { borderColor: cor.dourado, backgroundColor: cor.ouroClaro }]}>
            <Text style={{ fontFamily: fonte.forte, fontSize: 15, color: cor.texto }}>{p.titulo}</Text>
            <Text style={{ fontFamily: fonte.normal, fontSize: 13, lineHeight: 19, color: cor.textoSuave, marginTop: 2 }}>{p.sub}</Text>
          </Pressable>
        ))}
      </View>
      <Campo rotulo="Sua idade" placeholder="Ex.: 45" keyboardType="number-pad" maxLength={3} value={idade} onChangeText={(v) => setIdade(v.replace(/[^0-9]/g, ''))}
        estado={erroIdade ? 'erro' : idadeOk ? 'ok' : null} erro={erroIdade} />
      <Texto suave style={{ fontSize: 13 }}>Você pode olhar tudo sem criar conta. Para conversar, pedir orçamento ou anunciar, é preciso criar a conta.</Texto>
      <Botao titulo="Entrar" aoTocar={seguir} desligado={!cidade || !perfil || !idadeOk} />
      <Botao tipo="link" titulo="Já tenho conta · Entrar" aoTocar={() => router.push('/entrar')} />
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  perfil: { padding: 14, borderRadius: 14, borderWidth: 1.5, borderColor: cor.borda, backgroundColor: cor.campo },
});
