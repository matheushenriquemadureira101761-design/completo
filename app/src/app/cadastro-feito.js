import { useEffect, useState } from 'react';
import { View, Text } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import Tela from '../componentes/Tela';
import { Botao, Nota, Titulo, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { iniciarAjudante, fecharAjudante } from '../servicos/ajudante';
import { cor, fonte } from '../tema';

export default function CadastroFeito() {
  const [me, setMe] = useState(null);
  useEffect(() => { api('/me').then(setMe).catch(() => {}); }, []);
  const ate = me?.usuario?.testeFimBR ?? '';
  const noTeste = !me || me.situacao?.estado === 'teste'; // a equipe pode ter desligado o teste (painel > Planos e regras)
  const dias = me?.regras?.testeDias ?? 7;
  const tituloDoTeste = !me || me.plano === 'basico' ? `${dias} dias do plano Básico de graça` : `${dias} dias de teste`;
  return (
    <Tela>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderColor: cor.ok, backgroundColor: cor.aviso, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke={cor.ok} strokeWidth={3}><Path d="M20 6L9 17l-5-5" /></Svg>
        </View>
        <Titulo>Cadastro feito!</Titulo>
      </View>
      {noTeste && <View style={{ alignItems: 'center', gap: 4, padding: 16, borderRadius: 16, borderWidth: 2, borderColor: cor.dourado, backgroundColor: cor.campo }}>
        <Text style={{ fontFamily: fonte.forte, fontSize: 13, color: cor.dourado }}>{tituloDoTeste}</Text>
        <Text style={{ fontFamily: fonte.titulo, fontSize: 22, color: cor.texto }}>{ate ? `Vale até ${ate}` : ' '}</Text>
        <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado }}>Sem cartão e sem cobrança automática.</Text>
      </View>}
      <Texto centro>Use à vontade: procure máquinas, fretes e serviços, fale com quem oferece e anuncie o que você oferece.</Texto>
      <Nota>{noTeste ? 'Depois do teste você continua no plano Gratuito, sem perder nada. Vamos te avisar antes de acabar.' : 'Você está no plano Gratuito, que é para sempre. Quando quiser mais, é só conhecer o Plano Básico.'}</Nota>
      <Botao titulo="Me mostrar como usar, passo a passo" aoTocar={() => { iniciarAjudante(); router.replace('/inicio'); }} />
      <Botao tipo="contorno" titulo="Já sei usar, pular o guia" aoTocar={() => { fecharAjudante(); router.replace('/inicio'); }} />
    </Tela>
  );
}
