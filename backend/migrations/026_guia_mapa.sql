-- Guia da região: posição no mapa, site da empresa e origem do cadastro (OpenStreetMap, dados abertos ODbL).
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS site TEXT NOT NULL DEFAULT '' CHECK (char_length(site) <= 200);
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS osm_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS guia_empresas_osm ON guia_empresas (osm_id) WHERE osm_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS guia_importacoes (fonte TEXT PRIMARY KEY, feita_em TIMESTAMPTZ NOT NULL DEFAULT NOW());
