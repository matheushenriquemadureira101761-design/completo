import { useCallback, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Mensagem, Texto } from '../componentes/ui';
import { CartaoAnuncio } from '../componentes/marketplace';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { cor } from '../tema';

/** Anúncios salvos: os que saíram do ar ou foram pausados deixam de aparecer. */
export default function Favoritos() {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState(null);
  useFocusEffect(useCallback(() => {
    api('/favoritos').then((r) => setLista(r.itens ?? [])).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); });
  }, []));
  return (
    <Tela compacto titulo="Salvos" subtitulo="Anúncios que você guardou">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {lista === null && !erro && <ActivityIndicator color={cor.dourado} />}
      {lista?.length === 0 && <Texto centro>Você ainda não salvou nada. Toque na estrela de um anúncio para guardar.</Texto>}
      {lista?.map((a) => <View key={a.id}><CartaoAnuncio a={a} /></View>)}
    </Tela>
  );
}
