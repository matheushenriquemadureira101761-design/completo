import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Escolha, Rotulo, Mensagem, Texto } from '../componentes/ui';
import { validarCelular, formatarCelular, normalizarCelular } from '../lib/validacao';
import { api } from '../servicos/api';

const CANAIS = [{ valor: 'whatsapp', rotulo: 'WhatsApp' }, { valor: 'sms', rotulo: 'SMS' }];
const POR_CANAL = { whatsapp: 'pelo WhatsApp', sms: 'por SMS' };

/** Entrar numa conta que já existe: só o celular e o código que chega. Não existe senha. */
export default function Entrar() {
  const [celular, setCelular] = useState('');
  const [canal, setCanal] = useState('whatsapp');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const d = normalizarCelular(celular);
  const erroCel = d.length ? validarCelular(celular) : null;
  const celOk = d.length > 0 && !erroCel;

  async function enviarCodigo() {
    setErro(null); setEnviando(true);
    try {
      const resp = await api('/auth/codigo', { metodo: 'POST', autenticado: false, corpo: { whatsapp: d, canal } });
      router.push({ pathname: '/codigo', params: { whatsapp: d, canal: resp.canal, digitos: String(resp.digitos), espera: String(resp.esperaSeg), destino: formatarCelular(d), email: '', modo: 'entrar' } });
    } catch (e) { setErro(e.message); } finally { setEnviando(false); }
  }

  return (
    <Tela compacto titulo="Entrar" subtitulo={null}>
      <Texto>Digite o celular do seu cadastro. Vamos enviar um código para você entrar. Não precisa de senha.</Texto>
      <Campo rotulo="Celular (WhatsApp)" placeholder="(66) 99999-9999" keyboardType="phone-pad" autoComplete="tel" value={formatarCelular(celular)}
        onChangeText={(t) => setCelular(normalizarCelular(t).slice(0, 13))} estado={erroCel ? 'erro' : celOk ? 'ok' : null} erro={erroCel} />
      <View style={{ gap: 8 }}>
        <Rotulo>Por onde você quer receber o código?</Rotulo>
        <Escolha opcoes={CANAIS} valor={canal} aoMudar={setCanal} />
      </View>
      {erro && <Mensagem>{erro}</Mensagem>}
      <Botao titulo={`Enviar código ${POR_CANAL[canal]}`} aoTocar={enviarCodigo} desligado={!celOk} carregando={enviando} />
      <Botao tipo="link" titulo="Ainda não tenho conta · Fazer cadastro" aoTocar={() => router.replace('/entrada')} />
    </Tela>
  );
}
