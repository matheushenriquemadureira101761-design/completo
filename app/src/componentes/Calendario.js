// Calendário completo (mês a mês) no visual Empresarial Clean. Três usos:
//   <CampoData>     uma data (ex.: dia de saída)           → aoMudar('AAAA-MM-DD')
//   <CampoPeriodo>  data inicial e, se quiser, a final      → aoMudar({ inicio, fim })
//   <CalendarioVarios> vários dias soltos (ex.: dias ocupados) → aoMudar(['AAAA-MM-DD', ...])
// Datas são sempre texto 'AAAA-MM-DD' (sem fuso), como no servidor. O servidor confere tudo de novo.
import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { cor, fonte, raio } from '../tema';
import { chaveData, hojeLocal, somarDiasTexto, partesData, nomeDoDia, dataLonga } from '../lib/datasTexto';

export { chaveData, hojeLocal, somarDiasTexto, dataLonga };

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const partes = partesData;

function Seta({ virada, desligada, aoTocar, rotulo }) {
  return (
    <Pressable onPress={aoTocar} disabled={desligada} accessibilityRole="button" accessibilityLabel={rotulo} hitSlop={6} style={[estilos.seta, desligada && { opacity: 0.3 }]}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={cor.texto} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={virada ? undefined : { transform: [{ rotate: '180deg' }] }}><Path d="M15 18l-6-6 6-6" /></Svg>
    </Pressable>
  );
}

/**
 * Grade de um mês. `estado(data)` devolve 'inicio' | 'fim' | 'dentro' | 'marcada' | null para pintar os dias.
 * `min` e `max` travam dias e meses fora do que o servidor aceita.
 */
function Grade({ inicioDoMes, min, max, estado, aoEscolher }) {
  const [ano, setAno] = useState(inicioDoMes.a);
  const [mes, setMes] = useState(inicioDoMes.m);
  const hoje = hojeLocal();
  const primeiro = new Date(ano, mes, 1).getDay();
  const dias = new Date(ano, mes + 1, 0).getDate();
  const celulas = useMemo(() => {
    const c = Array(primeiro).fill(null);
    for (let d = 1; d <= dias; d++) c.push(d);
    while (c.length % 7) c.push(null);
    return c;
  }, [primeiro, dias]);
  const antes = chaveData(ano, mes, 1) <= (min ?? '0000-00-00') ? true : false;
  const depois = max ? chaveData(ano, mes, dias) >= max : false;
  const irMes = (delta) => { const t = new Date(ano, mes + delta, 1); setAno(t.getFullYear()); setMes(t.getMonth()); };

  return (
    <View style={estilos.caixa}>
      <View style={estilos.topo}>
        <Seta virada rotulo="Mês anterior" desligada={antes} aoTocar={() => irMes(-1)} />
        <Text style={estilos.mes} accessibilityRole="header" accessibilityLiveRegion="polite">{MESES[mes]} {ano}</Text>
        <Seta rotulo="Próximo mês" desligada={depois} aoTocar={() => irMes(1)} />
      </View>
      <View style={estilos.linha}>{SEMANA.map((s, i) => <Text key={i} style={estilos.semana}>{s}</Text>)}</View>
      {Array.from({ length: celulas.length / 7 }, (_, l) => (
        <View key={l} style={estilos.linha}>
          {celulas.slice(l * 7, l * 7 + 7).map((d, i) => {
            if (d == null) return <View key={i} style={estilos.celula} />;
            const data = chaveData(ano, mes, d);
            const fora = (min && data < min) || (max && data > max);
            const e = estado(data);
            const ponta = e === 'inicio' || e === 'fim' || e === 'marcada';
            return (
              <Pressable key={i} disabled={fora} onPress={() => aoEscolher(data)} accessibilityRole="button"
                accessibilityLabel={`${nomeDoDia(data)}, ${d} de ${MESES[mes].toLowerCase()}`} accessibilityState={{ selected: ponta, disabled: Boolean(fora) }}
                style={[estilos.celula, e === 'dentro' && estilos.dentro, e === 'inicio' && estilos.dentro, e === 'fim' && estilos.dentro]}>
                <View style={[estilos.dia, ponta && estilos.diaMarcado, !ponta && data === hoje && estilos.hoje]}>
                  <Text style={[estilos.diaTexto, ponta && { color: '#FFFFFF', fontFamily: fonte.forte }, fora && { color: cor.desligadoTexto, opacity: 0.45 }]}>{d}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const inicioDe = (valor, min) => partes(valor || min || hojeLocal());

function Gaveta({ rotulo, resumo, vazio, aberto, aoAlternar, children, ajuda }) {
  return (
    <View style={{ gap: 6 }}>
      {rotulo ? <Text style={estilos.rotulo}>{rotulo}</Text> : null}
      <Pressable onPress={aoAlternar} accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={`${rotulo ?? 'Data'}: ${resumo || vazio}. Toque para ${aberto ? 'fechar' : 'abrir'} o calendário`}
        style={[estilos.campo, aberto && { borderColor: cor.dourado }]}>
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={cor.textoSuave} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d="M3 9h18M7 3v4M17 3v4M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z" /></Svg>
        <Text style={[estilos.campoTexto, !resumo && { color: cor.textoApagado, fontFamily: fonte.normal }]}>{resumo || vazio}</Text>
        <Text style={estilos.campoAcao}>{aberto ? 'Fechar' : 'Escolher'}</Text>
      </Pressable>
      {aberto && children}
      {ajuda ? <Text style={estilos.ajuda}>{ajuda}</Text> : null}
    </View>
  );
}

/** Uma data só. `min` padrão: hoje. */
export function CampoData({ rotulo, valor, aoMudar, min = hojeLocal(), max = null, vazio = 'Escolha a data', ajuda = null }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Gaveta rotulo={rotulo} resumo={dataLonga(valor)} vazio={vazio} aberto={aberto} aoAlternar={() => setAberto((a) => !a)} ajuda={ajuda}>
      <View style={estilos.atalhos}>
        {[['Hoje', hojeLocal()], ['Amanhã', somarDiasTexto(hojeLocal(), 1)]].filter(([, d]) => d >= min && (!max || d <= max)).map(([t, d]) => (
          <Pressable key={t} onPress={() => { aoMudar(d); setAberto(false); }} style={estilos.atalho} accessibilityRole="button"><Text style={estilos.atalhoTexto}>{t}</Text></Pressable>
        ))}
      </View>
      <Grade inicioDoMes={inicioDe(valor, min)} min={min} max={max} estado={(d) => (d === valor ? 'marcada' : null)} aoEscolher={(d) => { aoMudar(d); setAberto(false); }} />
    </Gaveta>
  );
}

/**
 * Período: toque na data inicial e, se quiser, na final. Tocar de novo numa data anterior à inicial recomeça.
 * `maxDias` limita o tamanho do período (o servidor aceita até 60).
 */
export function CampoPeriodo({ rotulo, inicio, fim, aoMudar, min = hojeLocal(), max = null, maxDias = 60, vazio = 'Escolha a data', ajuda = null }) {
  const [aberto, setAberto] = useState(false);
  const limite = inicio && !fim ? somarDiasTexto(inicio, maxDias - 1) : null; // com início escolhido, a data final só vai até aqui
  function escolher(d) {
    if (!inicio || fim || d < inicio) { aoMudar({ inicio: d, fim: null }); return; } // começa um período novo
    if (d === inicio) { aoMudar({ inicio, fim: null }); setAberto(false); return; } // um dia só
    aoMudar({ inicio, fim: d }); setAberto(false);
  }
  const resumo = inicio ? (fim ? `${dataLonga(inicio)}  até  ${dataLonga(fim)}` : dataLonga(inicio)) : '';
  return (
    <Gaveta rotulo={rotulo} resumo={resumo} vazio={vazio} aberto={aberto} aoAlternar={() => setAberto((a) => !a)} ajuda={ajuda}>
      <Text style={estilos.dica}>{!inicio || fim ? 'Toque no primeiro dia.' : 'Toque no último dia (ou toque no mesmo dia se for um dia só).'}</Text>
      <Grade inicioDoMes={inicioDe(inicio, min)} min={min} max={limite && max ? (limite < max ? limite : max) : limite ?? max}
        estado={(d) => (d === inicio ? 'inicio' : d === fim ? 'fim' : inicio && fim && d > inicio && d < fim ? 'dentro' : null)} aoEscolher={escolher} />
      {inicio ? <Pressable onPress={() => { aoMudar({ inicio: null, fim: null }); }} accessibilityRole="button" style={estilos.limpar}><Text style={estilos.atalhoTexto}>Limpar datas</Text></Pressable> : null}
    </Gaveta>
  );
}

/** Vários dias soltos (ex.: dias em que o veículo já está ocupado). */
export function CalendarioVarios({ valores, aoMudar, min = hojeLocal(), max = null }) {
  const set = new Set(valores);
  return (
    <Grade inicioDoMes={inicioDe(valores[0], min)} min={min} max={max} estado={(d) => (set.has(d) ? 'marcada' : null)}
      aoEscolher={(d) => aoMudar(set.has(d) ? valores.filter((x) => x !== d) : [...valores, d].sort())} />
  );
}

const estilos = StyleSheet.create({
  rotulo: { fontFamily: fonte.media, fontSize: 14, color: cor.textoSuave },
  campo: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: raio.campo, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.campo },
  campoTexto: { flex: 1, fontFamily: fonte.media, fontSize: 15, color: cor.texto },
  campoAcao: { fontFamily: fonte.forte, fontSize: 13, color: cor.verde },
  ajuda: { fontFamily: fonte.normal, fontSize: 12, color: cor.textoApagado, lineHeight: 17 },
  dica: { fontFamily: fonte.media, fontSize: 12, color: cor.textoSuave },
  caixa: { padding: 10, borderRadius: raio.cartao, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  mes: { fontFamily: fonte.titulo, fontSize: 16, color: cor.texto },
  seta: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  linha: { flexDirection: 'row' },
  semana: { flex: 1, textAlign: 'center', fontFamily: fonte.forte, fontSize: 12, color: cor.textoApagado, paddingVertical: 6 },
  celula: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40 },
  dentro: { backgroundColor: cor.verdeClaro },
  dia: { width: '86%', aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  diaMarcado: { backgroundColor: cor.dourado },
  hoje: { borderWidth: 1.5, borderColor: cor.verde },
  diaTexto: { fontFamily: fonte.media, fontSize: 14, color: cor.texto },
  atalhos: { flexDirection: 'row', gap: 8 },
  atalho: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: cor.borda, backgroundColor: cor.folha, alignItems: 'center', justifyContent: 'center' },
  atalhoTexto: { fontFamily: fonte.media, fontSize: 13, color: cor.textoSuave },
  limpar: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' },
});
