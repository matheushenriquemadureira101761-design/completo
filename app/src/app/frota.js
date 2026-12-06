import { useCallback, useState } from 'react';
import { View, Text, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Rotulo, Texto } from '../componentes/ui';
import { abrirSuporte } from '../componentes/Assinar';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { validarCelular, formatarCelular } from '../lib/validacao';
import { dataCurta } from '../lib/util';
import { cor, fonte, raio, sombra } from '../tema';

const PAPEL = { dono: 'Dono', gestor: 'Gestor', motorista: 'Motorista' };
const ESTADO = { contratado: 'Contratado', em_andamento: 'Em andamento', aguardando_confirmacao: 'Aguardando confirmação' };
const reais = (c) => `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

function Opcao({ ativo, titulo, aoTocar }) {
  return (
    <Pressable onPress={aoTocar} accessibilityRole="radio" accessibilityState={{ checked: ativo }} style={[estilos.opcao, ativo && estilos.on]}>
      <Text style={{ fontFamily: fonte.media, fontSize: 13, color: ativo ? '#FFFFFF' : cor.textoSuave }}>{titulo}</Text>
    </Pressable>
  );
}

/** Gestão de frotas (Plano Pró): equipe, motorista por veículo e por negócio, relatório. Opcional, fora do caminho de quem não usa. */
export default function Frota() {
  const [f, setF] = useState(null);
  const [rel, setRel] = useState(null);
  const [erro, setErro] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [zap, setZap] = useState('');
  const [papel, setPapel] = useState('motorista');

  const carregar = useCallback(async () => {
    try {
      const dados = await api('/frota');
      setF(dados);
      if (dados.ativa && dados.papel !== 'motorista') setRel(await api('/frota/relatorio?dias=30').catch(() => null));
    } catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { carregar(); }, [carregar]));

  async function agir(chave, caminho, metodo = 'POST', corpo) {
    setErro(null); setOcupado(chave);
    try { await api(caminho, { metodo, corpo }); await carregar(); return true; }
    catch (e) { if (!(await tratarErroDeAcesso(e))) setErro(e.message); return false; }
    finally { setOcupado(null); }
  }
  async function convidar() {
    const ok = await agir('convite', '/frota/membros', 'POST', { whatsapp: zap, papel });
    if (ok) setZap('');
  }
  const sair = () => Alert.alert('Sair da equipe?', 'Você deixa de ver os negócios desta frota.', [
    { text: 'Voltar', style: 'cancel' }, { text: 'Sair', style: 'destructive', onPress: () => agir('sair', `/frota/membros/${f.meuVinculoId}`, 'DELETE') },
  ]);
  const tirar = (m) => Alert.alert(`Tirar ${m.nome} da equipe?`, 'Os negócios que já aconteceram continuam no histórico.', [
    { text: 'Voltar', style: 'cancel' }, { text: 'Tirar', style: 'destructive', onPress: () => agir(`m${m.id}`, `/frota/membros/${m.id}`, 'DELETE') },
  ]);

  const motoristas = (f?.membros ?? []).filter((m) => m.papel === 'motorista' && m.status === 'ativo');
  const erroZap = zap.trim() ? validarCelular(zap) : null;

  return (
    <Tela compacto titulo="Gestão de frotas" subtitulo="Equipe, motoristas e negócios da sua empresa">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />
      {erro && <Mensagem>{erro}</Mensagem>}
      {f === null && !erro && <ActivityIndicator color={cor.dourado} />}

      {f?.convites?.length > 0 && f.convites.map((c) => (
        <View key={c.id} style={[estilos.cartao, { borderColor: cor.ouro }]}>
          <Text style={estilos.nome}>Convite de {c.dono}</Text>
          <Texto suave>Você foi convidado como {PAPEL[c.papel].toLowerCase()} da frota.</Texto>
          <Botao titulo="Aceitar convite" aoTocar={() => agir(`a${c.id}`, `/frota/convites/${c.id}/aceitar`)} carregando={ocupado === `a${c.id}`} />
          <Botao tipo="link" titulo="Recusar" aoTocar={() => agir(`r${c.id}`, `/frota/convites/${c.id}/recusar`)} />
        </View>
      ))}

      {f && !f.ativa && (
        <View style={estilos.cartao}>
          <Text style={estilos.nome}>Gestão de frotas é do Plano Pró</Text>
          <Texto suave>Para empresas e produtores com mais de um veículo: monte a equipe, escolha o motorista de cada veículo e de cada negócio e acompanhe os números. Quem não precisa nem vê nada disso.</Texto>
          <Botao tipo="contorno" titulo="Quero saber mais" aoTocar={abrirSuporte} />
        </View>
      )}

      {f?.ativa && f.papel === 'motorista' && (
        <View style={estilos.cartao}>
          <Text style={estilos.nome}>Você é motorista de {f.dono}</Text>
          <Texto suave>Os negócios designados a você aparecem em "Meus negócios", onde você inicia o transporte, compartilha a localização e informa a entrega.</Texto>
          <Botao titulo="Ver meus negócios" aoTocar={() => router.push('/meus-negocios')} />
          <Botao tipo="link" titulo="Sair da equipe" aoTocar={() => sair()} />
        </View>
      )}

      {f?.ativa && f.papel !== 'motorista' && (<>
        {rel && (
          <View style={estilos.cartao}>
            <Text style={estilos.nome}>Últimos {rel.dias} dias</Text>
            <View style={estilos.numeros}>
              <View style={estilos.numero}><Text style={estilos.valor}>{rel.concluidos}</Text><Text style={estilos.rotulo}>concluídos</Text></View>
              <View style={estilos.numero}><Text style={estilos.valor}>{(rel.negocios.em_andamento ?? 0) + (rel.negocios.aguardando_confirmacao ?? 0)}</Text><Text style={estilos.rotulo}>em andamento</Text></View>
              <View style={estilos.numero}><Text style={estilos.valor}>{rel.negocios.contratado ?? 0}</Text><Text style={estilos.rotulo}>a iniciar</Text></View>
            </View>
            <Text style={estilos.detalhe}>Valor dos negócios concluídos: <Text style={{ fontFamily: fonte.forte, color: cor.texto }}>{reais(rel.valorConcluidoCentavos)}</Text></Text>
            {rel.porVeiculo.length > 0 && <Text style={estilos.detalhe}>Por veículo: {rel.porVeiculo.map((v) => `${v.veiculo} (${v.negocios})`).join(' · ')}</Text>}
            {rel.porMotorista.length > 0 && <Text style={estilos.detalhe}>Por motorista: {rel.porMotorista.map((m) => `${m.motorista} (${m.negocios})`).join(' · ')}</Text>}
          </View>
        )}

        {f.papel === 'gestor' && f.meuVinculoId ? <Botao tipo="link" titulo="Sair da equipe" aoTocar={sair} /> : null}
        <Text style={estilos.secao}>Equipe</Text>
        {f.membros.length === 0 && <Texto suave>Ninguém na equipe ainda.</Texto>}
        {f.membros.map((m) => (
          <View key={m.id} style={estilos.linhaMembro}>
            <View style={{ flex: 1 }}>
              <Text style={estilos.nome}>{m.nome}</Text>
              <Text style={estilos.detalhe}>{PAPEL[m.papel]}{m.status === 'convidado' ? ' · convite pendente' : ''}{m.whatsapp ? ` · ${m.whatsapp}` : ''}</Text>
            </View>
            {f.papel === 'dono' && <Pressable onPress={() => tirar(m)} accessibilityRole="button" accessibilityLabel={`Tirar ${m.nome}`} style={estilos.tirar}><Text style={estilos.tirarTexto}>Tirar</Text></Pressable>}
          </View>
        ))}
        {f.papel === 'dono' && (
          <View style={estilos.cartao}>
            <Text style={estilos.nome}>Convidar pessoa</Text>
            <Texto suave style={{ fontSize: 13 }}>A pessoa precisa ter conta na AGROVINC e aceitar o convite.</Texto>
            <Campo rotulo="WhatsApp da pessoa" keyboardType="phone-pad" placeholder="(66) 99999-9999" value={zap} onChangeText={(v) => setZap(formatarCelular(v))} erro={erroZap} />
            <Rotulo>Função</Rotulo>
            <View style={estilos.linha}>
              <Opcao ativo={papel === 'motorista'} titulo="Motorista" aoTocar={() => setPapel('motorista')} />
              <Opcao ativo={papel === 'gestor'} titulo="Gestor" aoTocar={() => setPapel('gestor')} />
            </View>
            <Texto suave style={{ fontSize: 12 }}>{papel === 'motorista' ? 'Motorista inicia o transporte, compartilha a localização e informa a entrega nos negócios designados a ele.' : 'Gestor vê a frota, escolhe motoristas e age pela empresa nos negócios. Só o dono convida e tira pessoas.'}</Texto>
            <Botao titulo="Enviar convite" aoTocar={convidar} carregando={ocupado === 'convite'} desligado={!zap.trim() || Boolean(erroZap)} />
          </View>
        )}

        <Text style={estilos.secao}>Veículos e motorista padrão</Text>
        {f.veiculos.length === 0 && <Texto suave>Cadastre veículos em "Meus veículos".</Texto>}
        {f.veiculos.map((v) => (
          <View key={v.id} style={estilos.cartao}>
            <Text style={estilos.nome}>{v.marcaModelo}</Text>
            <Text style={estilos.detalhe}>{v.tipoNome}{v.capacidadeKg ? ` · ${v.capacidadeKg.toLocaleString('pt-BR')} kg` : ''} · {v.status === 'ativo' ? (v.emOperacao ? `${v.emOperacao} negócio(s) ativo(s)` : 'livre') : 'pausado'}</Text>
            {motoristas.length === 0 ? <Text style={estilos.detalhe}>Convide um motorista para designar.</Text> : (
              <View style={estilos.linha}>
                <Opcao ativo={!v.motoristaId} titulo="Sem motorista" aoTocar={() => agir(`v${v.id}`, `/frota/veiculos/${v.id}/motorista`, 'PATCH', { motoristaId: null })} />
                {motoristas.map((m) => <Opcao key={m.id} ativo={v.motoristaId === m.usuarioId} titulo={m.nome} aoTocar={() => agir(`v${v.id}`, `/frota/veiculos/${v.id}/motorista`, 'PATCH', { motoristaId: m.usuarioId })} />)}
              </View>
            )}
          </View>
        ))}

        <Text style={estilos.secao}>Negócios em aberto</Text>
        {f.operacoes.length === 0 && <Texto suave>Nenhum negócio em aberto.</Texto>}
        {f.operacoes.map((o) => (
          <View key={o.id} style={estilos.cartao}>
            <Text style={estilos.nome} numberOfLines={2}>{o.titulo}</Text>
            <Text style={estilos.detalhe}>{ESTADO[o.estado]}{o.dataServico ? ` · ${dataCurta(o.dataServico)}` : ''}{o.veiculo ? ` · ${o.veiculo}` : ''}</Text>
            {motoristas.length > 0 && (
              <View style={estilos.linha}>
                <Opcao ativo={!o.motoristaId} titulo="Sem motorista" aoTocar={() => agir(`o${o.id}`, `/frota/operacoes/${o.id}/motorista`, 'PATCH', { motoristaId: null })} />
                {motoristas.map((m) => <Opcao key={m.id} ativo={o.motoristaId === m.usuarioId} titulo={m.nome} aoTocar={() => agir(`o${o.id}`, `/frota/operacoes/${o.id}/motorista`, 'PATCH', { motoristaId: m.usuarioId })} />)}
              </View>
            )}
          </View>
        ))}
      </>)}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  secao: { fontFamily: fonte.titulo, fontSize: 18, color: cor.texto, marginTop: 8 },
  cartao: { padding: 16, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 10, ...sombra.suave },
  nome: { fontFamily: fonte.forte, fontSize: 15, color: cor.texto },
  detalhe: { fontFamily: fonte.normal, fontSize: 13, lineHeight: 19, color: cor.textoSuave },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: { minHeight: 44, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: cor.dourado, borderColor: cor.dourado },
  linhaMembro: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha },
  tirar: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  tirarTexto: { fontFamily: fonte.forte, fontSize: 13, color: cor.erro },
  numeros: { flexDirection: 'row', gap: 10 },
  numero: { flex: 1, padding: 12, borderRadius: raio.campo, backgroundColor: cor.verdeClaro, alignItems: 'center' },
  valor: { fontFamily: fonte.titulo, fontSize: 24, color: cor.verde },
  rotulo: { fontFamily: fonte.normal, fontSize: 11, color: cor.textoSuave },
});
