import { useCallback, useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import { Botao, Campo, Mensagem, Texto } from '../../componentes/ui';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { dataCurta, reaisParaCentavos } from '../../lib/util';
import { cor, fonte, raio } from '../../tema';

const STATUS = { enviada: 'Oferta enviada', aceita: 'Oferta aceita', recusada: 'Oferta recusada', cancelada: 'Cancelada' };

function Carga({ c, rotaId, veiculoId, aoMudar }) {
  const [propondo, setPropondo] = useState(false);
  const [valor, setValor] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);
  const centavos = reaisParaCentavos(valor);
  const ok = Number.isInteger(centavos) && centavos > 0;

  async function enviar() {
    setErro(null); setSalvando(true);
    try { await api(`/cargas/${c.id}/interesse`, { metodo: 'POST', corpo: { veiculoId, rotaId, valorCentavos: centavos } }); setPropondo(false); aoMudar(); }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); } finally { setSalvando(false); }
  }
  return (
    <View style={estilos.cartao}>
      <Text style={estilos.nome}>{c.cargaNome}{c.pesoKg ? ` · ${c.pesoKg.toLocaleString('pt-BR')} kg` : ''}</Text>
      <Text style={estilos.detalhe}>{c.origem} → {c.destino}</Text>
      <Text style={estilos.detalhe}>Para {dataCurta(c.dataDesejada)}{c.dataFim ? ` a ${dataCurta(c.dataFim)}` : ''} · de {c.contratante}</Text>
      <Text style={estilos.detalhe}>Fica a {c.kmOrigem} km da sua saída e a {c.kmDestino} km do seu destino</Text>
      {c.meuInteresse ? <Text style={estilos.status}>{STATUS[c.meuInteresse]}</Text> : null}
      {!propondo && (!c.meuInteresse || c.meuInteresse === 'enviada') && <Botao tipo="contorno" titulo={c.meuInteresse ? 'Mudar o valor' : 'Tenho interesse'} aoTocar={() => setPropondo(true)} />}
      {propondo && (
        <View style={{ gap: 8 }}>
          <Campo rotulo="Quanto você cobra para levar? (R$)" keyboardType="numeric" placeholder="Ex.: 8500,00" value={valor} onChangeText={setValor} />
          <Texto suave style={{ fontSize: 12 }}>É uma oferta. Quem publicou a carga decide se aceita.</Texto>
          {erro && <Mensagem>{erro}</Mensagem>}
          <Botao titulo="Enviar oferta" aoTocar={enviar} carregando={salvando} desligado={!ok} />
          <Botao tipo="link" titulo="Cancelar" aoTocar={() => setPropondo(false)} />
        </View>
      )}
    </View>
  );
}

/** Retorno Inteligente: cargas abertas que combinam com a rota. É uma sugestão, a decisão é sua e de quem publicou. */
export default function Retorno() {
  const { id } = useLocalSearchParams();
  const [r, setR] = useState(null);
  const [veiculoId, setVeiculoId] = useState(null);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(async () => {
    try {
      const dados = await api(`/estrada/${id}/retorno`);
      setR(dados);
      if (!veiculoId) {
        const rotas = (await api('/estrada/minhas')).itens ?? [];
        setVeiculoId(rotas.find((x) => String(x.id) === String(id))?.veiculoId ?? null);
      }
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, [id, veiculoId]);
  useEffect(() => { carregar(); }, [carregar]);

  return (
    <Tela compacto titulo="Cargas para o retorno" subtitulo={r?.rota?.origem ? `${r.rota.origem} → ${r.rota.destino}` : null}>
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {!r && !erro && <ActivityIndicator color={cor.dourado} />}
      {r?.rota?.situacao && r.rota.situacao !== 'ativa' && <Texto centro>Esta rota {r.rota.situacao === 'expirada' ? 'já passou da data' : 'foi cancelada'}.</Texto>}
      {r?.rota?.situacao === 'ativa' && r.itens.length === 0 && <Texto centro>Nenhuma carga combina com esta rota agora. Volte mais tarde: novas cargas aparecem a todo momento.</Texto>}
      {r?.rota?.situacao === 'ativa' && r.itens.length > 0 && <Texto suave style={{ fontSize: 13 }}>Só mostramos cargas que o seu veículo aceita, que cabem, que são para a data da saída e ficam perto da sua rota.</Texto>}
      {r?.itens?.map((c) => <Carga key={c.id} c={c} rotaId={Number(id)} veiculoId={veiculoId} aoMudar={carregar} />)}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 6 },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  status: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde },
});
