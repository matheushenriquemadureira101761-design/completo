import { useCallback, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { destinoDoAviso } from '../servicos/avisos';
import { cor, fonte, raio, sombra } from '../tema';

const quando = (iso) => {
  const d = new Date(iso); const min = Math.round((Date.now() - d.getTime()) / 60000);
  if (min < 2) return 'agora'; if (min < 60) return `há ${min} min`; if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Caixa de notificações: tudo o que chegou, mesmo o que você não viu no celular. */
export default function Notificacoes() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const carregar = useCallback(() => {
    api('/notificacoes').then(setDados).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []);
  useFocusEffect(carregar);

  async function abrir(n) {
    if (!n.lida) api(`/notificacoes/${n.id}/ler`, { metodo: 'POST' }).catch(() => {});
    const destino = destinoDoAviso(n);
    if (destino) router.push(destino); else carregar();
  }
  /** Resposta à pergunta do primeiro aviso de motorista: continuar recebendo ou parar. */
  async function responderAviso(receber) {
    try { await api('/estrada/avisos', { metodo: 'POST', corpo: { receber } }); } catch (e) { setErro(e.message); }
    carregar();
  }
  async function lerTodas() { await api('/notificacoes/ler-todas', { metodo: 'POST' }).catch(() => {}); carregar(); }

  return (
    <Tela compacto titulo="Avisos" subtitulo={dados?.naoLidas ? `${dados.naoLidas} para ver` : 'Tudo em dia'}>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {dados === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {dados?.naoLidas > 0 && <Botao tipo="contorno" titulo="Marcar todos como lidos" aoTocar={lerTodas} />}
      {dados?.itens.length === 0 && <Texto centro>Nenhum aviso ainda. Quando chegar pedido, proposta, mensagem ou motorista na sua rota, aparece aqui.</Texto>}
      {dados?.itens.map((n) => (
        <View key={n.id} style={[estilos.cartao, !n.lida && estilos.novo]}>
          <Pressable onPress={() => abrir(n)} accessibilityRole="button" accessibilityLabel={`${n.lida ? '' : 'Não lido. '}${n.titulo}. ${n.corpo}`} style={({ pressed }) => [{ gap: 4 }, pressed && { opacity: 0.85 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {!n.lida ? <View style={estilos.ponto} /> : null}
              <Text style={[estilos.titulo, { flex: 1 }]} numberOfLines={2}>{n.titulo}</Text>
              <Text style={estilos.hora}>{quando(n.em)}</Text>
            </View>
            {n.corpo ? <Text style={estilos.corpo}>{n.corpo}</Text> : null}
          </Pressable>
          {n.pergunta && (
            <View style={{ gap: 8, marginTop: 6 }}>
              <Botao titulo="Pedir orçamento" aoTocar={() => { responderAviso(true); router.push('/cargas'); }} />
              <Botao tipo="contorno" titulo="Sim, continuar recebendo" aoTocar={() => responderAviso(true)} />
              <Botao tipo="link" titulo="Não quero receber esses avisos" aoTocar={() => responderAviso(false)} />
            </View>
          )}
        </View>
      ))}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 4, minHeight: 64, ...sombra.suave },
  novo: { borderColor: cor.verde, backgroundColor: cor.verdeClaro },
  ponto: { width: 9, height: 9, borderRadius: 5, backgroundColor: cor.ok },
  titulo: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  hora: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado },
  corpo: { fontFamily: fonte.normal, fontSize: 13, lineHeight: 19, color: cor.textoSuave },
});
