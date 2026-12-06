import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Tela from '../../componentes/Tela';
import { Botao, Campo, Rotulo, Mensagem, Texto, Titulo } from '../../componentes/ui';
import { FotoAnuncio } from '../../componentes/marketplace';
import { CampoCidade } from '../../componentes/BuscaRota';
import { CampoPeriodo } from '../../componentes/Calendario';
import { Icone } from '../../componentes/icones';
import { api } from '../../servicos/api';
import { tratarErroDeAcesso } from '../../servicos/erros';
import { exigirConta } from '../../servicos/gate';
import { lerUltimaBusca } from '../../servicos/ultimaBusca';
import { CARGAS } from '../../lib/veiculos';
import { dataCurta } from '../../lib/util';
import { cor, fonte, raio } from '../../tema';

/** Pedido objetivo: o que levar, de onde, para onde e quando. Texto livre é opcional. */
export default function PedirOrcamento() {
  const { id } = useLocalSearchParams();
  const [a, setA] = useState(null);
  const [carga, setCarga] = useState(null);
  const [origem, setOrigem] = useState(null);
  const [destino, setDestino] = useState(null);
  const [buscaOrigem, setBuscaOrigem] = useState('');
  const [buscaDestino, setBuscaDestino] = useState('');
  const [data, setData] = useState(null);
  const [dataFim, setDataFim] = useState(null);
  const [mensagem, setMensagem] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [conflito, setConflito] = useState(null); // resposta 409: próxima data livre e alternativas
  const [enviado, setEnviado] = useState(false);

  // O que a pessoa acabou de procurar já vem preenchido (carga, de onde sai e para onde vai); ela só confere.
  useEffect(() => {
    const b = lerUltimaBusca();
    if (!b) return;
    if (b.origem && !b.origem.ambigua) setOrigem({ nome: b.origem.nome, uf: b.origem.uf });
    if (b.destino && !b.destino.ambigua) setDestino({ nome: b.destino.nome, uf: b.destino.uf });
  }, []);
  useEffect(() => {
    const b = lerUltimaBusca();
    if (a && b?.cargas?.length) { const ok = b.cargas.find((c) => (a.veiculo?.cargas ?? Object.keys(CARGAS)).includes(c)); if (ok) setCarga((atual) => atual ?? ok); }
  }, [a]);
  useEffect(() => { api(`/anuncios/${id}`).then(setA).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }); }, [id]);

  // Frete: mostra só as cargas que o veículo do anúncio aceita; sem veículo cadastrado, todas as de transporte.
  const frete = a?.categoria === 'fretes';
  const cargasPossiveis = useMemo(() => {
    const ids = a?.veiculo?.cargas ?? Object.keys(CARGAS);
    return ids.filter((c) => CARGAS[c]);
  }, [a]);
  const precisaCarga = Boolean(a?.veiculo);

  async function enviar() {
    if (!(await exigirConta('pedir orçamento'))) return;
    setErro(null); setConflito(null); setEnviando(true);
    try {
      const corpo = {
        mensagem: mensagem.trim(), dataDesejada: data, ...(dataFim ? { dataFim } : {}), ...(carga ? { carga } : {}),
        ...(origem ? { origemCidade: origem.nome, origemUf: origem.uf } : {}), ...(destino ? { destinoCidade: destino.nome, destinoUf: destino.uf } : {}),
      };
      await api(`/anuncios/${id}/orcamentos`, { metodo: 'POST', corpo });
      setEnviado(true);
    } catch (e) {
      if (e.status === 409 && (e.dados?.alternativas || e.dados?.proximaDataLivre)) { setErro(e.message); setConflito(e.dados); }
      else if (!(await tratarErroDeAcesso(e))) setErro(e.message);
    } finally { setEnviando(false); }
  }

  if (enviado) {
    return (
      <Tela compacto titulo="Pedido enviado" subtitulo={null}>
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 10 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderColor: cor.ok, backgroundColor: cor.verdeClaro, alignItems: 'center', justifyContent: 'center' }}><Icone nome="check" cor={cor.ok} t={36} sw={3} /></View>
          <Titulo>Pedido enviado!</Titulo>
          <Texto centro>Quem oferece foi avisado. Quando ele responder ou mandar uma proposta, você vê em "Pedidos".</Texto>
        </View>
        <Botao titulo="Ver meus pedidos" aoTocar={() => router.replace('/pedidos')} />
        <Botao tipo="link" titulo="Voltar para o anúncio" aoTocar={() => router.back()} />
      </Tela>
    );
  }

  const faltaCarga = precisaCarga && !carga;
  return (
    <Tela compacto titulo={frete ? 'Pedir transporte' : 'Pedir orçamento'} subtitulo={null}>
      {a && (
        <View style={estilos.resumo}>
          <FotoAnuncio url={a.foto} categoria={a.categoria} titulo={a.titulo} largura={64} altura={64} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontFamily: fonte.forte, fontSize: 15, color: cor.texto }} numberOfLines={2}>{a.titulo}</Text>
            <Text style={{ fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado }}>{a.fornecedor.nome}{a.veiculo ? ` · ${a.veiculo.marcaModelo}` : ''}</Text>
            <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }}>{a.preco}<Text style={{ fontFamily: fonte.normal, color: cor.textoApagado }}>{a.unidade}</Text></Text>
          </View>
        </View>
      )}

      {frete && (<>
        <View style={{ gap: 8 }}>
          <Rotulo>O que vai ser transportado?{precisaCarga ? '' : ' (opcional)'}</Rotulo>
          <View style={estilos.linha}>
            {cargasPossiveis.map((c) => (
              <Pressable key={c} onPress={() => setCarga(carga === c ? null : c)} accessibilityRole="radio" accessibilityState={{ checked: carga === c }} style={[estilos.opcao, carga === c && estilos.on]}>
                <Text style={{ fontFamily: fonte.media, fontSize: 14, color: carga === c ? '#FFFFFF' : cor.textoSuave }}>{CARGAS[c].nome}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <CampoCidade rotulo="De onde sai? (opcional)" cidade={origem} aoDefinir={setOrigem} texto={buscaOrigem} aoDigitar={setBuscaOrigem} />
        <CampoCidade rotulo="Para onde vai? (opcional)" cidade={destino} aoDefinir={setDestino} texto={buscaDestino} aoDigitar={setBuscaDestino} />
      </>)}

      <CampoPeriodo rotulo="Quando você precisa?" inicio={data} fim={dataFim} aoMudar={({ inicio, fim }) => { setData(inicio); setDataFim(fim); }} vazio="Ainda não sei"
        ajuda="Escolha um dia, ou o primeiro e o último dia se aceita um período. Pode deixar em branco." />

      <Campo rotulo={frete ? 'Algo mais que quem oferece precisa saber? (opcional)' : 'Onde e para quê? Conte em uma frase (opcional)'} placeholder={frete ? 'Ex.: o acesso é por estrada de terra.' : 'Ex.: 200 hectares de soja, fazenda a 20 km da cidade, preciso na semana que vem.'} multiline maxLength={800}
        value={mensagem} onChangeText={setMensagem} style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <Texto suave style={{ fontSize: 13, lineHeight: 19 }}>Quem oferece recebe o seu nome para te responder.</Texto>

      {erro && <Mensagem>{erro}</Mensagem>}
      {conflito?.proximaDataLivre && (
        <Botao tipo="contorno" titulo={`Usar a próxima data livre (${dataCurta(conflito.proximaDataLivre)})`} aoTocar={() => { setData(conflito.proximaDataLivre); setDataFim(null); setConflito(null); setErro(null); }} />
      )}
      {conflito?.alternativas?.length > 0 && (
        <View style={{ gap: 8 }}>
          <Rotulo>Outras opções que aceitam essa carga</Rotulo>
          {conflito.alternativas.map((alt) => (
            <Pressable key={alt.id} onPress={() => router.replace(`/anuncio/${alt.id}`)} accessibilityRole="button" style={estilos.alternativa}>
              <Text style={{ fontFamily: fonte.forte, fontSize: 14, color: cor.texto }} numberOfLines={2}>{alt.titulo}</Text>
              <Text style={{ fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado }}>{alt.cidade} - {alt.uf} · {alt.preco}{alt.unidade}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Botao titulo={data ? `Pedir para ${dataCurta(data)}${dataFim ? ` a ${dataCurta(dataFim)}` : ''}` : 'Enviar pedido'} aoTocar={enviar} carregando={enviando} desligado={!a || faltaCarga} />
      {faltaCarga && <Texto suave style={{ fontSize: 13 }}>Escolha o que vai ser transportado para continuar.</Texto>}
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  resumo: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  dia: { width: 56, minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  diaTexto: { fontFamily: fonte.forte, fontSize: 14, color: cor.textoSuave },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  alternativa: { padding: 12, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 3, minHeight: 56 },
});
