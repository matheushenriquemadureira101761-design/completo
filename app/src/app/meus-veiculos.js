import { useCallback, useState } from 'react';
import ExigePerfil, { usePerfil } from '../componentes/ExigePerfil';
import { View, Text, Image, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { dataCurta } from '../lib/util';
import { urlCompleta } from '../componentes/marketplace';
import { cor, fonte, raio } from '../tema';

function situacao(v) {
  if (v.status === 'pausado') return { texto: 'Pausado (ninguém vê)', cor: cor.textoApagado };
  if (v.disponivelEm) return { texto: `Livre a partir de ${dataCurta(v.disponivelEm)}`, cor: cor.verde };
  return { texto: 'Livre agora', cor: cor.ok };
}

export default function MeusVeiculos() {
  const perfil = usePerfil();
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  const { anuncio } = useLocalSearchParams();
  const carregar = useCallback(async () => {
    try { setLista((await api('/veiculos')).itens); } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function mudar(v, status) {
    try { await api(`/veiculos/${v.id}/status`, { metodo: 'PATCH', corpo: { status } }); carregar(); } catch (e) { setErro(e.message); }
  }
  const remover = (v) => Alert.alert('Remover veículo?', `"${v.marcaModelo}" sai da sua lista. Anúncios que usam este veículo deixam de aparecer nas buscas.`, [
    { text: 'Cancelar', style: 'cancel' }, { text: 'Remover', style: 'destructive', onPress: () => mudar(v, 'removido') },
  ]);

  return (
    <Tela compacto titulo="Meus veículos" subtitulo="Cadastre uma vez, use em todos os anúncios">
      <ExigePerfil lado="oferece" perfil={perfil} sair>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {anuncio === '1' && <Mensagem tipo="ok">Veículo cadastrado! Seu anúncio já está no ar para quem precisa de frete.</Mensagem>}
      {erro && <Mensagem>{erro}</Mensagem>}
      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && <Texto centro>Você ainda não cadastrou nenhum veículo.</Texto>}
      {lista?.map((v) => {
        const s = situacao(v);
        return (
          <View key={v.id} style={estilos.cartao}>
            {v.fotos?.[0] ? <Image source={{ uri: urlCompleta(v.fotos[0].url) }} style={estilos.capa} resizeMode="cover" accessibilityLabel={`Foto de ${v.marcaModelo}`} /> : null}
            <Text style={estilos.nome}>{v.marcaModelo}</Text>
            <Text style={estilos.detalhe}>{v.tipoNome}{v.capacidadeKg ? ` · ${v.capacidadeKg.toLocaleString('pt-BR')} kg` : ''}</Text>
            <Text style={estilos.detalhe}>{v.segmentosNomes.join(' e ')} · {v.cidade} - {v.uf}</Text>
            <Text style={[estilos.situacao, { color: s.cor }]}>{s.texto}{v.indisponiveis.length ? ` · ${v.indisponiveis.length} dia(s) ocupado(s)` : ''}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Botao tipo="contorno" titulo="Editar" aoTocar={() => router.push(`/veiculo/${v.id}`)} /></View>
              <View style={{ flex: 1 }}><Botao tipo="contorno" titulo={v.status === 'ativo' ? 'Pausar' : 'Reativar'} aoTocar={() => mudar(v, v.status === 'ativo' ? 'pausado' : 'ativo')} /></View>
            </View>
            <Botao tipo="link" titulo="Remover" aoTocar={() => remover(v)} />
          </View>
        );
      })}
      <Botao titulo="Cadastrar veículo" aoTocar={() => router.push('/veiculo/novo')} />
      </ExigePerfil>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 6 },
  capa: { width: '100%', height: 150, borderRadius: raio.campo, backgroundColor: cor.verdeClaro, marginBottom: 4 },
  nome: { fontFamily: fonte.forte, fontSize: 16, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  situacao: { fontFamily: fonte.forte, fontSize: 13, marginBottom: 4 },
});
