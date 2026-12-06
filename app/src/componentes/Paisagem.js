// Ilustração de paisagem rural (campo, sol e o veículo). Aparece onde ainda não há foto: anúncio sem foto, destaque da tela inicial.
// É um desenho vetorial leve, no padrão de cores da marca. Foto de verdade sempre tem prioridade.
import { useId } from 'react';
import { Platform } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect, Circle, Path, G } from 'react-native-svg';

const CORES = ['#F2D98A', '#9CC4A5', '#2C6B50', '#124634', '#0B2E22'];

function Caminhao({ x, y }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Rect x="0" y="6" width="74" height="32" rx="3" fill="#FFFFFF" opacity="0.96" />
      <Path d="M74 14h20l12 14v10H74z" fill={CORES[4]} />
      <Rect x="80" y="18" width="12" height="9" rx="1" fill="#CFE8F5" />
      {[18, 52, 96].map((cx) => <G key={cx}><Circle cx={cx} cy="42" r="8" fill="#14191A" /><Circle cx={cx} cy="42" r="3.2" fill="#9AA5A0" /></G>)}
    </G>
  );
}
function Trator({ x, y }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Path d="M10 40V14h30l8 16h22v12z" fill={CORES[4]} />
      <Rect x="18" y="19" width="16" height="11" rx="1" fill="#CFE8F5" />
      <Circle cx="26" cy="46" r="15" fill="#14191A" /><Circle cx="26" cy="46" r="6" fill="#B9C0BC" />
      <Circle cx="68" cy="50" r="10" fill="#14191A" /><Circle cx="68" cy="50" r="4" fill="#B9C0BC" />
    </G>
  );
}

function Colheitadeira({ x, y }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Rect x="0" y="30" width="30" height="10" rx="2" fill="#C9A44C" />
      <Path d="M30 10h46v30H30z" fill={CORES[4]} />
      <Rect x="36" y="15" width="16" height="12" rx="1" fill="#CFE8F5" />
      <Rect x="56" y="4" width="22" height="8" rx="2" fill="#C9A44C" />
      <Circle cx="44" cy="46" r="12" fill="#14191A" /><Circle cx="44" cy="46" r="5" fill="#B9C0BC" />
      <Circle cx="72" cy="50" r="8" fill="#14191A" /><Circle cx="72" cy="50" r="3" fill="#B9C0BC" />
    </G>
  );
}
function Implemento({ x, y }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Rect x="0" y="24" width="86" height="6" rx="3" fill={CORES[4]} />
      {[8, 26, 44, 62, 80].map((cx) => <G key={cx}><Circle cx={cx} cy="40" r="9" fill="#14191A" /><Circle cx={cx} cy="40" r="3" fill="#C9A44C" /></G>)}
    </G>
  );
}
function Servico({ x, y }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <Rect x="26" y="10" width="34" height="8" rx="3" fill={CORES[4]} />
      <Rect x="4" y="6" width="22" height="3" rx="1.5" fill={CORES[4]} /><Rect x="60" y="6" width="22" height="3" rx="1.5" fill={CORES[4]} />
      {[34, 43, 52].map((cx) => <Path key={cx} d={`M${cx} 20v28`} stroke="#FFFFFF" strokeWidth="2" strokeDasharray="3 4" opacity="0.85" />)}
    </G>
  );
}

/** Escolhe o desenho pela categoria do anúncio (e pelo título, para colheitadeira). */
export function tipoDaIlustracao(categoria, titulo = '') {
  if (categoria === 'fretes') return 'caminhao';
  if (categoria === 'implementos') return 'implemento';
  if (categoria === 'servicos') return 'servico';
  if (/colheit/i.test(titulo)) return 'colheitadeira';
  return 'trator';
}

/** tipo: 'caminhao' | 'trator' | 'colheitadeira' | 'implemento' | 'servico'. A ilustração preenche a caixa (corta nas bordas, não deforma). */
export default function Paisagem({ largura, altura, tipo = 'caminhao', raio = 0 }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const h = 120; const w = Math.max(100, (largura / altura) * h);
  const veiculoX = Math.max(20, w * 0.22);
  return (
    <Svg width={largura} height={altura} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" style={{ borderRadius: raio }} {...(Platform.OS === 'web' ? { 'aria-hidden': true } : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' })}>
      <Defs><LinearGradient id={`c${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={CORES[0]} /><Stop offset="1" stopColor={CORES[1]} /></LinearGradient></Defs>
      <Rect width={w} height={h} fill={`url(#c${id})`} />
      <Circle cx={w * 0.8} cy={h * 0.28} r={h * 0.15} fill="#FFFFFF" opacity="0.7" />
      <Path d={`M0 ${h * 0.62} C${w * 0.2} ${h * 0.5} ${w * 0.37} ${h * 0.56} ${w * 0.57} ${h * 0.52} S${w * 0.87} ${h * 0.46} ${w} ${h * 0.54} V${h} H0z`} fill={CORES[2]} opacity="0.85" />
      <Path d={`M0 ${h * 0.74} C${w * 0.23} ${h * 0.64} ${w * 0.47} ${h * 0.72} ${w * 0.7} ${h * 0.67} S${w * 0.93} ${h * 0.66} ${w} ${h * 0.7} V${h} H0z`} fill={CORES[3]} />
      <Path d={`M0 ${h * 0.86} C${w * 0.27} ${h * 0.8} ${w * 0.53} ${h * 0.88} ${w} ${h * 0.82} V${h} H0z`} fill={CORES[4]} />
      {tipo === 'trator' ? <Trator x={veiculoX} y={h - 64} />
        : tipo === 'colheitadeira' ? <Colheitadeira x={veiculoX} y={h - 64} />
        : tipo === 'implemento' ? <Implemento x={veiculoX} y={h - 60} />
        : tipo === 'servico' ? <Servico x={veiculoX} y={h - 74} />
        : <Caminhao x={veiculoX} y={h - 62} />}
    </Svg>
  );
}
