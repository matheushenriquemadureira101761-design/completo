// Rota por estrada (não em linha reta) para o mapa do GPS e para a previsão de chegada.
// Usa um servidor de rotas compatível com OSRM (ROTAS_URL). O padrão é o servidor público de demonstração do OSRM:
// serve para desenvolver e para poucos acessos, mas NÃO é para produção. Em produção use o seu próprio OSRM,
// o Mapbox/Google (basta um adaptador aqui) ou outro serviço pago. Se o serviço falhar, o app cai para a linha reta.
const PADRAO = 'https://router.project-osrm.org';
const TTL_MS = 30 * 60 * 1000;
const MAX_PONTOS = 150;
const cache = new Map();

const arred = (n) => Math.round(n * 100) / 100; // ~1 km: pontos muito próximos reaproveitam a mesma rota

export function trajetoLigado() {
  const url = process.env.ROTAS_URL;
  if (url === 'desligado') return false;
  if (!url && process.env.MODO_TESTE === 'true') return false; // testes não dependem de internet
  return true;
}

/** Reduz a quantidade de pontos mantendo a forma da rota. */
export function simplificar(pontos, max = MAX_PONTOS) {
  if (pontos.length <= max) return pontos;
  const passo = (pontos.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => pontos[Math.round(i * passo)]);
}

/** a e b: [lat, lng]. Devolve { km, minutos, pontos:[[lat,lng]...] } ou null se não der. */
export async function rotaPorEstrada(a, b) {
  if (!trajetoLigado()) return null;
  const chave = `${arred(a[0])},${arred(a[1])}|${arred(b[0])},${arred(b[1])}`;
  const guardada = cache.get(chave);
  if (guardada && guardada.ate > Date.now()) return guardada.valor;
  const base = (process.env.ROTAS_URL || PADRAO).replace(/\/$/, '');
  try {
    const r = await fetch(`${base}/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const d = await r.json();
    const rota = d.routes?.[0];
    if (!rota?.geometry?.coordinates?.length) throw new Error('sem rota');
    const valor = {
      km: Math.round(rota.distance / 1000), minutos: Math.round(rota.duration / 60),
      pontos: simplificar(rota.geometry.coordinates.map(([lng, lat]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5])),
    };
    if (cache.size > 500) cache.clear();
    cache.set(chave, { valor, ate: Date.now() + TTL_MS });
    return valor;
  } catch (e) {
    console.warn('[Trajeto] sem rota por estrada:', e.message);
    return null;
  }
}

export const limparCacheDeTrajeto = () => cache.clear();
