// Levanta empresas do campo no OpenStreetMap (dados abertos, licença ODbL) e grava backend/src/conteudo/guia-osm.json.
// Uso: node backend/scripts/levantar-osm.mjs   (precisa de internet; leva alguns minutos)
// Só entram estabelecimentos com nome (oficinas, borracharias, agropecuárias, revendas de máquinas, silos). Fazendas e casas
// (propriedades de pessoas) NÃO entram. A cidade vem do endereço ou da cidade mais próxima (IBGE).
import { writeFileSync } from 'node:fs';
import { COORDENADAS } from '../src/lib/coordenadas.js';

const CAIXA = '(-16.6,-53.6,-9.8,-50.9)'; // Vale do Araguaia (MT/GO/TO): Barra do Garças, Aragarças, Nova Xavantina, Água Boa, Canarana, Confresa...
const BUSCAS = {
  oficina: ['nwr["shop"~"car_repair|tyres|motorcycle_repair"]', 'nwr["craft"~"mechanic|welder|metal_construction"]', 'nwr["amenity"="car_repair"]'],
  revenda: ['nwr["shop"~"agrarian|farm|tractor|machinery"]', 'nwr["shop"="car_parts"]'],
  outro: ['nwr["man_made"="silo"]["name"]', 'nwr["industrial"="agricultural"]["name"]'],
};
const TIPO_POR_OSM = (t, grupo) => (grupo === 'oficina' ? 'oficina' : grupo === 'revenda' ? 'revenda' : 'outro');

async function buscar(consulta) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'agrovinc-guia/1.0', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(consulta)}` });
      if (r.ok) return (await r.json()).elements;
    } catch { /* tenta de novo */ }
    await new Promise((ok) => setTimeout(ok, 12000));
  }
  throw new Error('OpenStreetMap não respondeu');
}

const cidades = Object.entries(COORDENADAS).map(([k, [lat, lng]]) => { const [cidade, uf] = k.split('|'); return { cidade, uf, lat, lng }; });
const dist = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos((a * Math.PI) / 180));
function cidadeMaisPerto(lat, lng) {
  let melhor = null; let m = 1e9;
  for (const c of cidades) { const d = dist(lat, lng, c.lat, c.lng); if (d < m) { m = d; melhor = c; } }
  return m <= 70 ? melhor : null;
}
const digitos = (v) => String(v ?? '').split(/[;,/]/)[0].replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
const urlSite = (v) => { const s = String(v ?? '').split(';')[0].trim(); if (!s) return ''; const u = /^https?:\/\//i.test(s) ? s : `https://${s}`; try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.toString().slice(0, 200) : ''; } catch { return ''; } };

const vistos = new Map();
for (const [grupo, filtros] of Object.entries(BUSCAS)) {
  const consulta = `[out:json][timeout:90];(${filtros.map((f) => `${f}${CAIXA};`).join('')});out center tags;`;
  for (const e of await buscar(consulta)) {
    const t = e.tags ?? {};
    const nome = String(t.name ?? '').replace(/\s+/g, ' ').trim();
    const lat = e.lat ?? e.center?.lat; const lng = e.lon ?? e.center?.lon;
    if (nome.length < 3 || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (t.landuse === 'farmyard' || /^fazenda\b|^sítio|^chácara|^curral$/i.test(nome)) continue;
    const id = `${e.type[0]}${e.id}`;
    if (vistos.has(id)) continue;
    const perto = cidadeMaisPerto(lat, lng);
    const cidade = perto?.cidade; const uf = perto?.uf;
    if (!cidade) continue;
    let tel = digitos(t.phone ?? t['contact:phone'] ?? t['contact:mobile'] ?? t.mobile);
    if (!/^\d{10,11}$/.test(tel)) tel = '';
    const rua = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
    vistos.set(id, { osm: id, nome: nome.slice(0, 120), tipo: TIPO_POR_OSM(t, grupo), cidade, uf, endereco: rua.slice(0, 200), telefone: tel, site: urlSite(t.website ?? t['contact:website']), lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
  }
}
const lista = [...vistos.values()].sort((a, b) => a.uf.localeCompare(b.uf) || a.cidade.localeCompare(b.cidade) || a.nome.localeCompare(b.nome));
writeFileSync(new URL('../src/conteudo/guia-osm.json', import.meta.url), JSON.stringify({ fonte: 'OpenStreetMap (ODbL)', gerado: new Date().toISOString().slice(0, 10), itens: lista }, null, 1));
const por = {}; for (const e of lista) por[e.cidade] = (por[e.cidade] ?? 0) + 1;
console.log(lista.length, 'empresas;', lista.filter((e) => e.telefone).length, 'com telefone;', lista.filter((e) => e.site).length, 'com site');
console.log(por);
