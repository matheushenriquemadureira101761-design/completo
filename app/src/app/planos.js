import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import Tela from '../componentes/Tela';
import { Botao } from '../componentes/ui';
import { BlocoAssinar, ResumoRegras } from '../componentes/Assinar';
import { api } from '../servicos/api';
import { cor, fonte, raio, sombra } from '../tema';

// Só o que já foi decidido e já existe. Os preços (Básico R$ 44,90 e Pró R$ 119,90) vêm do servidor; o Pró ainda é contratado
// falando com a equipe, que libera na conta.
// Os números do Gratuito e a foto/voz vêm do servidor (a equipe muda no painel > Planos e regras).
const gratuito = (r) => [
  `Até ${r?.limitesGratuito?.ofertasAtivas ?? 3} ofertas ativas (fretes, máquinas e serviços)`,
  `Até ${r?.limitesGratuito?.pedidosAtivos ?? 3} pedidos ativos (transporte, cargas abertas e "Preciso de…")`,
  r?.midiaNoGratuito === false ? 'Chat dentro do app, só com texto' : 'Chat dentro do app, com foto e voz',
  'Seu nome e perfil aparecem normalmente',
  'Na Estrada e Retorno Inteligente',
];
const BASICO = ['Tudo do Gratuito', 'WhatsApp do anunciante liberado', 'Acompanhe a carga pelo GPS do motorista', 'Calculadora de frete: custo da viagem, margem e valor a cobrar'];
const PRO = ['Tudo do Básico', 'Equipe com gestores e motoristas', 'Motorista designado por veículo e por negócio', 'Relatório da frota', 'Opcional: quem não precisa nem vê'];

function Check({ texto, claro = false }) {
  return (
    <View style={estilos.item}>
      <View style={[estilos.bolinha, claro && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={claro ? '#FFFFFF' : cor.ok} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"><Path d="M20 6L9 17l-5-5" /></Svg>
      </View>
      <Text style={[estilos.itemTexto, claro && { color: 'rgba(255,255,255,0.92)' }]}>{texto}</Text>
    </View>
  );
}

function Barra({ rotulo, usado, limite }) {
  const cheio = usado >= limite;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={estilos.usoRotulo}>{rotulo}</Text>
        <Text style={[estilos.usoRotulo, { fontFamily: fonte.forte, color: cheio ? cor.erro : cor.texto }]}>{usado} de {limite}</Text>
      </View>
      <View style={estilos.trilho} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: limite, now: Math.min(usado, limite) }}>
        <View style={[estilos.enchimento, { width: `${Math.min(usado / limite, 1) * 100}%`, backgroundColor: cheio ? cor.erro : cor.ok }]} />
      </View>
    </View>
  );
}

export default function Planos() {
  const [me, setMe] = useState(null);
  useEffect(() => { api('/me').then(setMe).catch(() => {}); }, []);
  const atual = me?.plano;
  const valor = me?.precos?.basico ?? me?.situacao?.valor ?? '44,90';
  const valorPro = me?.precos?.pro ?? '119,90';
  const emTeste = me?.situacao?.estado === 'teste';
  const selo = (id) => (atual === id ? <View style={estilos.seuPlano}><Text style={estilos.seuPlanoTexto}>Seu plano</Text></View> : null);

  return (
    <Tela compacto titulo="Planos" subtitulo="Escolha o que combina com o seu momento">
      <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />

      {atual === 'gratuito' && me?.uso && (
        <View style={estilos.uso} accessibilityLiveRegion="polite">
          <Text style={estilos.usoTitulo}>Seu uso no plano Gratuito</Text>
          <Barra rotulo="Ofertas ativas" usado={me.uso.ofertasAtivas} limite={me.limites.ofertasAtivas} />
          <Barra rotulo="Pedidos ativos" usado={me.uso.pedidosAtivos} limite={me.limites.pedidosAtivos} />
        </View>
      )}

      {/* Gratuito */}
      <View style={estilos.cartao}>
        <View style={estilos.cabeca}><Text style={estilos.nome}>Gratuito</Text>{selo('gratuito')}</View>
        <Text style={estilos.resumo}>Para usar sem pagar e sem prazo</Text>
        <Text style={estilos.preco}>R$ 0</Text>
        <View style={{ gap: 10 }}>{gratuito(me?.regras).map((t) => <Check key={t} texto={t} />)}</View>
      </View>

      {/* Básico: o destaque */}
      <View style={[estilos.cartao, estilos.destaque]}>
        <View style={estilos.faixaOuro}><Text style={estilos.faixaOuroTexto}>MAIS ESCOLHIDO</Text></View>
        <View style={estilos.cabeca}><Text style={[estilos.nome, { color: '#FFFFFF' }]}>Básico</Text>{selo('basico')}</View>
        <Text style={[estilos.resumo, { color: 'rgba(255,255,255,0.75)' }]}>{emTeste ? `Você está no teste grátis do Básico: ${me.situacao.diasRestantes === 1 ? 'último dia' : `${me.situacao.diasRestantes} dias`}. Depois, continua no Gratuito.` : 'Para negociar direto'}</Text>
        <Text style={[estilos.preco, { color: '#FFFFFF' }]}>R$ {valor}<Text style={[estilos.porMes, { color: 'rgba(255,255,255,0.75)' }]}>  por mês</Text></Text>
        <View style={{ gap: 10 }}>{BASICO.map((t) => <Check key={t} texto={t} claro />)}</View>
        {(atual === 'gratuito' || (atual === 'basico' && emTeste)) && <View style={estilos.painelBranco}><BlocoAssinar valor={valor} /></View>}
      </View>

      {/* Pró */}
      <View style={[estilos.cartao, estilos.cartaoPro]}>
        <View style={estilos.cabeca}><Text style={estilos.nome}>Pró</Text>{atual === 'pro' ? selo('pro') : <View style={estilos.etiquetaOuro}><Text style={estilos.etiquetaOuroTexto}>Para empresas</Text></View>}</View>
        <Text style={estilos.resumo}>Gestão de frotas para operações maiores</Text>
        <Text style={estilos.preco}>R$ {valorPro}<Text style={estilos.porMes}>  por mês</Text></Text>
        <View style={{ gap: 10 }}>{PRO.map((t) => <Check key={t} texto={t} />)}</View>
        {atual === 'pro'
          ? <Botao titulo="Abrir a gestão de frotas" aoTocar={() => router.push('/frota')} />
          : <BlocoAssinar valor={valorPro} plano="pro" />}
      </View>

      <ResumoRegras valor={valor} />
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 18, borderRadius: raio.cartao + 4, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 12, ...sombra.suave },
  destaque: { backgroundColor: cor.dourado, borderColor: cor.dourado, paddingTop: 30, ...sombra.forte },
  cartaoPro: { borderColor: cor.ouro, borderWidth: 1.5 },
  cabeca: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nome: { fontFamily: fonte.titulo, fontSize: 22, color: cor.texto },
  resumo: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoApagado, marginTop: -6 },
  preco: { fontFamily: fonte.titulo, fontSize: 28, color: cor.texto },
  porMes: { fontFamily: fonte.normal, fontSize: 13 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  bolinha: { width: 22, height: 22, borderRadius: 11, backgroundColor: cor.verdeClaro, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  itemTexto: { flex: 1, fontFamily: fonte.normal, fontSize: 14, lineHeight: 21, color: cor.textoSuave },
  faixaOuro: { position: 'absolute', top: 0, left: 18, backgroundColor: cor.ouro, paddingHorizontal: 12, paddingVertical: 5, borderBottomLeftRadius: 8, borderBottomRightRadius: 8 },
  faixaOuroTexto: { fontFamily: fonte.forte, fontSize: 10, letterSpacing: 1, color: '#FFFFFF' },
  etiquetaOuro: { backgroundColor: cor.ouroClaro, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  etiquetaOuroTexto: { fontFamily: fonte.forte, fontSize: 11, color: cor.ouro },
  seuPlano: { backgroundColor: cor.verdeClaro, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  seuPlanoTexto: { fontFamily: fonte.forte, fontSize: 11, color: cor.verde },
  painelBranco: { backgroundColor: cor.folha, borderRadius: raio.cartao, padding: 14, marginTop: 4 },
  uso: { padding: 16, borderRadius: raio.cartao, backgroundColor: cor.folha, borderWidth: 1, borderColor: cor.borda, gap: 12 },
  usoTitulo: { fontFamily: fonte.forte, fontSize: 14, color: cor.texto },
  usoRotulo: { fontFamily: fonte.normal, fontSize: 13, color: cor.textoSuave },
  trilho: { height: 8, borderRadius: 4, backgroundColor: cor.verdeClaro, overflow: 'hidden' },
  enchimento: { height: 8, borderRadius: 4 },
});
