// Geometria simples para "passa perto de mim": distância de um ponto ao trecho entre duas cidades (em linha reta).
// Aproximação plana (boa para centenas de km); não substitui a rota por estrada, que vem do serviço de rotas.
const R = 6371;
const rad = (g) => (g * Math.PI) / 180;

/** Distância em km de P ao segmento A→B. Pontos no formato [lat, lng]. */
export function distanciaAoTrecho(p, a, b) {
  const lat0 = rad((a[0] + b[0]) / 2);
  const xy = ([la, ln]) => [R * rad(ln) * Math.cos(lat0), R * rad(la)];
  const [px, py] = xy(p); const [ax, ay] = xy(a); const [bx, by] = xy(b);
  const dx = bx - ax; const dy = by - ay;
  const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
