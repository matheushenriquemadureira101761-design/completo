-- AGROVINC — segmentos: Cargas Gerais e Agronegócio.
-- 'ambos' só vale quando o anúncio realmente serve aos dois.
ALTER TABLE anuncios ADD COLUMN IF NOT EXISTS segmento TEXT NOT NULL DEFAULT 'agronegocio'
  CHECK (segmento IN ('cargas_gerais', 'agronegocio', 'ambos'));

-- Anúncios que já existiam: máquinas e implementos são do Agronegócio (o padrão acima).
-- Fretes e serviços antigos ficam visíveis nos dois até o dono confirmar o segmento ao editar o anúncio.
UPDATE anuncios SET segmento = 'ambos' WHERE categoria IN ('fretes', 'servicos');

CREATE INDEX IF NOT EXISTS anuncios_segmento ON anuncios (status, segmento);
