import { useEffect, useMemo, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { router, usePathname } from 'expo-router';
import Tela from '../componentes/Tela';
import { Botao, Campo, Mensagem, Texto } from '../componentes/ui';
import { api } from '../servicos/api';
import { tratarErroDeAcesso } from '../servicos/erros';
import { calcularFrete, reais, percentual, numeroBR } from '../lib/calculoFrete';
import { cor, fonte, raio, sombra } from '../tema';

const VAZIO = { precoCombustivel: '', consumo: '', distancia: '', margem: '', manutencao: '', pneus: '', pedagios: '', outros: '' };
/**
 * A vírgula é automática. Se a pessoa digitar a vírgula (ou ponto), vale o que ela digitou.
 * Se só digitar números, o app acha onde ela vai pelo valor que faz sentido: no combustível "630" vira 6,30 e "1010" vira 10,10;
 * o consumo não muda (a pessoa digita 14, 15 ou 2,5). "limite" é o maior valor possível do campo; sem limite, só números inteiros.
 */
function ajustar(texto, limite) {
  const t = String(texto ?? '').replace(/\./g, ',').replace(/[^0-9,]/g, '');
  const i = t.indexOf(',');
  if (i >= 0) {
    const a = t.slice(0, i).replace(/^0+/, '').slice(0, 9) || '0';
    return `${a},${t.slice(i + 1).replace(/,/g, '').slice(0, 2)}`;
  }
  const d = t.replace(/^0+/, '').slice(0, 9);
  if (!limite || d.length <= 1) return d;
  for (let k = Math.min(2, d.length); k >= 1; k--) {
    if (Number(d.slice(0, k)) <= limite) return d.length > k ? `${d.slice(0, k)},${d.slice(k, k + 2)}` : d;
  }
  return d;
}
const LIMITE = { precoCombustivel: 30 }; // só o combustível ganha vírgula automática; o consumo a pessoa digita como é (14, 15, 2,5)
const ROTULO_CUSTO = { combustivel: 'Combustível', manutencao: 'Manutenção', pneus: 'Pneus', pedagios: 'Pedágios', outros: 'Outros custos' };

function Linha({ rotulo, valor, forte, negativo, destaque }) {
  return (
    <View style={[estilos.linha, destaque && estilos.linhaDestaque]}>
      <Text style={[estilos.linhaRotulo, forte && { fontFamily: fonte.forte, color: cor.texto }]}>{rotulo}</Text>
      <Text style={[estilos.linhaValor, forte && { fontFamily: fonte.forte }, negativo && { color: cor.erro }, destaque && { fontSize: 20, color: cor.dourado }]}>{valor}</Text>
    </View>
  );
}

/** Calculadora de frete (Plano Básico): quanto custa a viagem, quanto quer ganhar e quanto cobrar. */
export default function CalculadoraFrete() {
  const caminho = usePathname();
  const [liberada, setLiberada] = useState(null); // null = carregando
  const [erroAcesso, setErroAcesso] = useState(null);
  const [c, setC] = useState(VAZIO);
  const [tocou, setTocou] = useState({}); // só mostra erro de um campo depois que a pessoa mexeu nele
  useEffect(() => {
    api('/me').then((r) => setLiberada(Boolean(r.calculadoraFrete))).catch(async (e) => { if (!(await tratarErroDeAcesso(e))) setErroAcesso(e.message); });
  }, []);
  const mudar = (campo) => (v) => { setC((x) => ({ ...x, [campo]: ajustar(v, LIMITE[campo]) })); setTocou((t) => ({ ...t, [campo]: true })); };
  const r = useMemo(() => calcularFrete(c), [c]);
  const erro = (campo) => (tocou[campo] ? r.erros?.[campo] : undefined);
  const estado = (campo) => (erro(campo) ? 'erro' : undefined);
  const limpar = () => { setC(VAZIO); setTocou({}); };
  const novoCalculo = () => { setC((x) => ({ ...VAZIO, precoCombustivel: x.precoCombustivel, consumo: x.consumo })); setTocou({}); }; // mantém combustível e consumo do veículo

  if (liberada === null && !erroAcesso) return <Tela compacto titulo="Calculadora de frete" subtitulo=" "><ActivityIndicator color={cor.dourado} /></Tela>;
  if (erroAcesso) return <Tela compacto titulo="Calculadora de frete" subtitulo=" "><Mensagem>{erroAcesso}</Mensagem></Tela>;
  if (!liberada) {
    return (
      <Tela compacto titulo="Calculadora de frete" subtitulo="Descubra quanto cobrar">
        {caminho !== '/calculadora' && <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />}
        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>Disponível no Plano Básico</Text>
          <Texto suave>Informe combustível, consumo e distância, some os custos da viagem e veja quanto cobrar para ter o lucro que você quer.</Texto>
          <Botao titulo="Conhecer o Plano Básico" aoTocar={() => router.push('/planos')} />
        </View>
      </Tela>
    );
  }

  return (
    <Tela compacto titulo="Calculadora de frete" subtitulo="Quanto custa a viagem e quanto cobrar">
      {caminho !== '/calculadora' && <Botao tipo="link" titulo="Voltar" aoTocar={() => router.back()} />}

      <View style={estilos.cartao}>
        <Text style={estilos.titulo}>Dados da viagem</Text>
        <Campo rotulo="Preço do combustível (R$ por litro)" placeholder="Ex.: 6,29" keyboardType="decimal-pad" value={c.precoCombustivel} onChangeText={mudar('precoCombustivel')} erro={erro('precoCombustivel')} estado={estado('precoCombustivel')} style={estilos.campoGrande} />
        <Campo rotulo="Consumo médio do veículo (km por litro)" placeholder="Ex.: 2,5" keyboardType="decimal-pad" value={c.consumo} onChangeText={mudar('consumo')} erro={erro('consumo')} estado={estado('consumo')} style={estilos.campoGrande} />
        <Campo rotulo="Distância total da viagem (km)" placeholder="Ex.: 376" keyboardType="decimal-pad" value={c.distancia} onChangeText={mudar('distancia')} erro={erro('distancia')} estado={estado('distancia')} style={estilos.campoGrande} />
        <Texto suave style={{ fontSize: 12 }}>Digite o total de quilômetros que o veículo vai rodar, contando ida e volta se houver. O app usa exatamente o número que você informar, sem multiplicar.</Texto>
        <Campo rotulo="Margem de lucro desejada (%)" placeholder="Ex.: 20" keyboardType="decimal-pad" value={c.margem} onChangeText={mudar('margem')} erro={erro('margem')} estado={estado('margem')} style={estilos.campoGrande} />
        <Texto suave style={{ fontSize: 12 }}>A margem é um acréscimo sobre o custo total da viagem. Com 20%, se a viagem custa R$ 1.000, você cobra R$ 1.200.</Texto>
      </View>

      <View style={estilos.cartao}>
        <Text style={estilos.titulo}>Outros custos da viagem (opcional)</Text>
        <Texto suave style={{ fontSize: 12 }}>Valores em reais. O que ficar em branco conta como R$ 0,00.</Texto>
        <Campo rotulo="Manutenção" placeholder="R$ 0,00" keyboardType="decimal-pad" value={c.manutencao} onChangeText={mudar('manutencao')} erro={erro('manutencao')} estado={estado('manutencao')} style={estilos.campoGrande} />
        <Campo rotulo="Pneus" placeholder="R$ 0,00" keyboardType="decimal-pad" value={c.pneus} onChangeText={mudar('pneus')} erro={erro('pneus')} estado={estado('pneus')} style={estilos.campoGrande} />
        <Campo rotulo="Pedágios" placeholder="R$ 0,00" keyboardType="decimal-pad" value={c.pedagios} onChangeText={mudar('pedagios')} erro={erro('pedagios')} estado={estado('pedagios')} style={estilos.campoGrande} />
        <Campo rotulo="Outros custos operacionais" placeholder="R$ 0,00" keyboardType="decimal-pad" value={c.outros} onChangeText={mudar('outros')} erro={erro('outros')} estado={estado('outros')} style={estilos.campoGrande} />
      </View>

      {!r.pronto && (
        <View style={estilos.aviso} accessibilityLiveRegion="polite">
          <Text style={estilos.avisoTexto}>
            {r.faltando.length ? `Preencha para ver o resultado: ${r.faltando.map((f) => ({ precoCombustivel: 'preço do combustível', consumo: 'consumo', distancia: 'distância', margem: 'margem de lucro' }[f])).join(', ')}.` : 'Corrija os campos em vermelho para ver o resultado.'}
          </Text>
        </View>
      )}

      {r.pronto && (<>
        <View style={estilos.destaque} accessibilityLiveRegion="polite">
          <Text style={estilos.destaqueRotulo}>Valor sugerido para cobrar pelo frete</Text>
          <Text style={estilos.destaqueValor}>{reais(r.frete)}</Text>
          <Text style={estilos.destaqueSub}>{reais(r.fretePorKm)} por km · lucro estimado de {reais(r.lucroEstimado)}</Text>
        </View>

        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>Resultado</Text>
          <Linha rotulo="Distância total percorrida" valor={`${numeroBR(r.distanciaKm)} km`} />
          <Linha rotulo="Litros necessários" valor={`${numeroBR(r.litros)} L`} />
          <Linha rotulo="Custo por litro" valor={reais(r.precoLitro)} />
          <Linha rotulo="Gasto total com combustível" valor={reais(r.custos.combustivel)} />
          <Linha rotulo="Custo operacional total" valor={reais(r.custoTotal)} forte />
          <Linha rotulo="Margem de lucro escolhida" valor={percentual(r.margem)} />
          <Linha rotulo="Valor do lucro" valor={reais(r.lucro)} />
          <Linha rotulo="Valor sugerido do frete" valor={reais(r.frete)} forte destaque />
        </View>

        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>Quanto você gasta na viagem</Text>
          <Texto suave style={{ fontSize: 13 }}>Combustível: {numeroBR(r.distanciaKm)} km ÷ {numeroBR(r.consumo)} km/L = {numeroBR(r.litros)} litros, a {reais(r.precoLitro)} cada.</Texto>
          {Object.keys(ROTULO_CUSTO).map((k) => <Linha key={k} rotulo={ROTULO_CUSTO[k]} valor={reais(r.custos[k])} />)}
          <Linha rotulo="Total dos custos" valor={reais(r.custoTotal)} forte />
          <Texto suave style={{ fontSize: 12 }}>O lucro é calculado depois de somar todos esses custos: {reais(r.custoTotal)} × {percentual(r.margem)} = {reais(r.lucro)}.</Texto>
        </View>

        <View style={estilos.cartao}>
          <Text style={estilos.titulo}>Seu lucro de verdade</Text>
          <Linha rotulo="Valor cobrado pelo frete" valor={reais(r.frete)} forte />
          {Object.keys(ROTULO_CUSTO).map((k) => <Linha key={k} rotulo={`(−) ${ROTULO_CUSTO[k]}`} valor={reais(r.custos[k])} negativo />)}
          <Linha rotulo="(=) Lucro estimado da viagem" valor={reais(r.lucroEstimado)} forte destaque />
          <Texto suave style={{ fontSize: 12 }}>É o que sobra depois de pagar todos os custos informados acima. Custos que você não preencheu (salário do motorista, seguro, depreciação, impostos) não entram na conta.</Texto>
        </View>
      </>)}

      <View style={{ gap: 8 }}>
        <Botao tipo="contorno" titulo="Calcular outra viagem" aoTocar={novoCalculo} />
        <Botao tipo="link" titulo="Apagar tudo e começar de novo" aoTocar={limpar} />
      </View>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartao: { padding: 16, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, gap: 12, ...sombra.suave },
  titulo: { fontFamily: fonte.titulo, fontSize: 18, color: cor.texto },
  campoGrande: { minHeight: 56, fontSize: 18 },
  aviso: { padding: 14, borderRadius: raio.cartao, backgroundColor: cor.verdeClaro },
  avisoTexto: { fontFamily: fonte.media, fontSize: 14, color: cor.textoSuave, lineHeight: 20 },
  destaque: { padding: 18, borderRadius: raio.cartao, backgroundColor: cor.dourado, gap: 4, ...sombra.forte },
  destaqueRotulo: { fontFamily: fonte.media, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  destaqueValor: { fontFamily: fonte.titulo, fontSize: 36, color: '#FFFFFF' },
  destaqueSub: { fontFamily: fonte.normal, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  linha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 4 },
  linhaDestaque: { borderTopWidth: 1, borderTopColor: cor.borda, paddingTop: 10, marginTop: 4 },
  linhaRotulo: { flex: 1, fontFamily: fonte.normal, fontSize: 14, color: cor.textoSuave },
  linhaValor: { fontFamily: fonte.media, fontSize: 15, color: cor.texto },
});
