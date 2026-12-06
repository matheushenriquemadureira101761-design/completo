import { readFileSync } from 'node:fs';
import { pool } from './db.js';

/**
 * Coloca no Guia as empresas levantadas no OpenStreetMap (arquivo conteudo/guia-osm.json, dados abertos ODbL).
 * Roda uma vez por levantamento (guarda em guia_importacoes), então o que a equipe remover ou esconder no painel não volta sozinho.
 */
export async function importarGuiaOsm() {
  let dados;
  try { dados = JSON.parse(readFileSync(new URL('./conteudo/guia-osm.json', import.meta.url), 'utf8')); } catch { return 0; }
  const chave = `osm-${dados.gerado}`;
  if ((await pool.query('SELECT 1 FROM guia_importacoes WHERE fonte = $1', [chave])).rowCount) return 0;
  let n = 0;
  for (const e of dados.itens ?? []) {
    const r = await pool.query(
      `INSERT INTO guia_empresas (nome, tipo, servicos, cidade, uf, endereco, telefone, site, lat, lng, osm_id, fonte)
       VALUES ($1,$2,'',$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
      [e.nome, e.tipo, e.cidade, e.uf, e.endereco ?? '', e.telefone ?? '', e.site ?? '', e.lat, e.lng, e.osm, 'OpenStreetMap (ODbL)']);
    n += r.rowCount;
  }
  await pool.query('INSERT INTO guia_importacoes (fonte) VALUES ($1)', [chave]);
  console.log(`Guia: ${n} empresas do OpenStreetMap importadas.`);
  return n;
}
