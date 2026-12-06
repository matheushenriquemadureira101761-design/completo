import { useCallback, useState } from 'react';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { dataCurta, reaisParaCentavos } from '../lib/util';
import { cor, fonte, raio, sombra } from '../tema';

function Cartao({ d, aoMudar }) {
  const [abrir, setAbrir] = useState(false);
  const [anuncioId, setAnuncioId] = useState(d.meusAnuncios[0]?.id);
  const [valor, setValor] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const centavos = reaisParaCentavos(valor);
  const ok = Number.isInteger(centavos) && centavos > 0;
  async function enviar() {
    setErro(null); setEnviando(true);
    try { await api(`/demandas/${d.id}/proposta`, { metodo: 'POST', corpo: { anuncioId, valorCentavos: centavos, mensagem: mensagem.trim() } }); setAbrir(false); aoMudar(); }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setEnviando(false); }
  }
  return (
    <View style={estilos.cartao}>
      <Text style={estilos.nome}>{d.titulo}</Text>
      <Text style={estilos.detalhe}>{d.categoriaNome}{d.quantidadeTexto ? ` · ${d.quantidadeTexto}` : ''} · para {dataCurta(d.dataDesejada)}{d.dataFim ? ` a ${dataCurta(d.dataFim)}` : ''}</Text>
      <Text style={estilos.detalhe}>{d.local} · a {d.distanciaKm} km do seu anúncio · de {d.contratante}</Text>
      {d.descricao ? <Text style={estilos.descricao}>{d.descricao}</Text> : null}
      {d.minhaProposta ? <Text style={estilos.status}>{d.minhaProposta === 'aceita' ? 'Sua resposta foi aceita' : d.minhaProposta === 'recusada' ? 'Sua resposta foi recusada' : 'Você já respondeu'}</Text> : null}
      {!abrir && (!d.minhaProposta || d.minhaProposta === 'enviada') && <Botao titulo={d.minhaProposta ? 'Mudar o valor' : 'Responder com um valor'} aoTocar={() => setAbrir(true)} />}
      {abrir && (
        <View style={{ gap: 8 }}>
          {d.meusAnuncios.length > 1 && (
            <View style={estilos.linha}>{d.meusAnuncios.map((a) => (
              <Pressable key={a.id} onPress={() => setAnuncioId(a.id)} accessibilityRole="radio" accessibilityState={{ checked: anuncioId === a.id }} style={[estilos.opcao, anuncioId === a.id && estilos.on]}>
                <Text style={{ fontFamily: fonte.media, fontSize: 13, color: anuncioId === a.id ? '#FFFFFF' : cor.textoSuave }} numberOfLines={1}>{a.titulo}</Text>
              </Pressable>))}</View>
          )}
          <Campo rotulo="Quanto você cobra por tudo? (R$)" keyboardType="numeric" placeholder="Ex.: 15000,00" value={valor} onChangeText={setValor} />
          <Campo rotulo="Recado (opcional)" placeholder="Ex.: levo o operador junto." maxLength={300} value={mensagem} onChangeText={setMensagem} />
          {erro && <Mensagem>{erro}</Mensagem>}
          <Botao titulo="Enviar resposta" aoTocar={enviar} carregando={enviando} desligado={!ok || !anuncioId} />
          <Botao tipo="link" titulo="Cancelar" aoTocar={() => setAbrir(false)} />
        </View>
      )}
    </View>
  );
}

/** Oportunidades: pedidos de quem precisa do que você oferece, perto de você. */
export default function Oportunidades() {
  const perfil = usePerfil();
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const carregar = useCallback(() => {
    api('/demandas').then(setDados).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []);
  useFocusEffect(carregar);
  return (
    <Tela compacto titulo="Oportunidades" subtitulo="Quem precisa do que você oferece">
      <ExigePerfil lado="oferece" perfil={perfil} sair>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {dados === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {dados?.semAnuncios && <Texto centro>Para ver pedidos de clientes, publique um anúncio do que você oferece (máquina, implemento ou serviço).</Texto>}
      {dados?.semAnuncios && <Botao titulo="Anunciar agora" aoTocar={() => router.replace('/(abas)/anunciar')} />}
      {dados && !dados.semAnuncios && dados.itens.length === 0 && <Texto centro>Nenhum pedido por perto agora. Quando alguém precisar do que você oferece, você recebe um aviso.</Texto>}
      {dados?.itens?.map((d) => <Cartao key={d.id} d={d} aoMudar={carregar} />)}
      </ExigePerfil>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 8, ...sombra.suave },
  nome: { fontFamily: fonte.titulo, fontSize: 18, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  descricao: { fontFamily: fonte.normal, fontSize: 14, lineHeight: 20, color: cor.textoSuave },
  status: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 12, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, justifyContent: 'center', maxWidth: '100%' },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
});
