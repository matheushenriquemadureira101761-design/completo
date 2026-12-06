// Fundo da faixa superior: verde-floresta com brilho no canto e linhas de relevo (curvas de nível) bem sutis.
import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect, Ellipse } from 'react-native-svg';
import { cor } from '../tema';

export default function FundoHero({ raioBorda = 30 }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg style={[StyleSheet.absoluteFill, { borderBottomLeftRadius: raioBorda, borderBottomRightRadius: raioBorda }]} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
      <Defs>
        <RadialGradient id={`g${id}`} cx="100%" cy="0%" rx="120%" ry="100%" fx="100%" fy="0%">
          <Stop offset="0" stopColor={cor.verdeMedio} /><Stop offset="0.55" stopColor={cor.dourado} /><Stop offset="1" stopColor={cor.verdeEscuro} />
        </RadialGradient>
      </Defs>
      <Rect width="100" height="100" fill={`url(#g${id})`} />
      {[28, 44, 60, 76, 92].map((r) => <Ellipse key={r} cx="108" cy="-8" rx={r} ry={r * 0.9} fill="none" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="0.35" />)}
    </Svg>
  );
}
