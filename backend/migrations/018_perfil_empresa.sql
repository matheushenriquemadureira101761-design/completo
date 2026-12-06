-- Perfil com cara de empresa: logo, nome da empresa, apresentacao e fotos (frota, galpao, equipe).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS nome_empresa TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sobre TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS logo TEXT;
CREATE TABLE IF NOT EXISTS perfil_fotos (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  arquivo     TEXT NOT NULL,
  ordem       SMALLINT NOT NULL DEFAULT 0,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS perfil_fotos_usuario ON perfil_fotos (usuario_id, ordem);
