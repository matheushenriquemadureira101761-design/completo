import { pool } from './db.js';
import { config } from './config.js';

/**
 * Só para servidor de TESTE: apaga todos os dados (contas, anúncios, conversas...) uma única vez por valor da variável ZERAR_BANCO.
 * Para zerar de novo, troque o valor da variável (ex.: zerar1, zerar2). Nunca roda em produção (exige MODO_TESTE=true).
 * Guarda o valor já usado para não apagar de novo quando o servidor reinicia ou acorda.
 */
export async function zerarBancoDeTeste() {
  const chave = String(process.env.ZERAR_BANCO ?? '').trim();
  if (!chave) return false;
  if (!config.modoTeste) { console.error('ZERAR_BANCO ignorado: só funciona com MODO_TESTE=true.'); return false; }
  await pool.query('CREATE TABLE IF NOT EXISTS zeradas_teste (chave TEXT PRIMARY KEY, em TIMESTAMPTZ NOT NULL DEFAULT NOW())');
  if ((await pool.query('SELECT 1 FROM zeradas_teste WHERE chave = $1', [chave])).rowCount) return false;
  const { rows } = await pool.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('migracoes', 'zeradas_teste')`);
  if (rows.length) await pool.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await pool.query('INSERT INTO zeradas_teste (chave) VALUES ($1)', [chave]);
  console.log(`Banco de teste zerado (${rows.length} tabelas).`);
  return true;
}
