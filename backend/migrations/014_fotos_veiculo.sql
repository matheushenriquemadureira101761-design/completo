-- AGROVINC - fotos dos veiculos (cadastro unico): quem contrata ve qual e o caminhao.
CREATE TABLE IF NOT EXISTS veiculo_fotos (
  id          BIGSERIAL PRIMARY KEY,
  veiculo_id  BIGINT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  arquivo     TEXT NOT NULL,
  ordem       SMALLINT NOT NULL DEFAULT 0,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS veiculo_fotos_veiculo ON veiculo_fotos (veiculo_id, ordem, id);
