-- AGROVINC — Meus veículos: cada veículo é cadastrado uma única vez e reutilizado em anúncios e pedidos.
CREATE TABLE IF NOT EXISTS veiculos (
  id              BIGSERIAL PRIMARY KEY,
  dono_id         BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo            TEXT NOT NULL,
  marca_modelo    TEXT NOT NULL CHECK (char_length(marca_modelo) BETWEEN 2 AND 60),
  capacidade_kg   INTEGER CHECK (capacidade_kg IS NULL OR capacidade_kg > 0),
  comprimento_m   NUMERIC(5,2),
  largura_m       NUMERIC(5,2),
  altura_m        NUMERIC(5,2),
  cargas          TEXT[] NOT NULL DEFAULT '{}',          -- tipos de carga aceitos (lib/veiculos.js)
  segmentos       TEXT[] NOT NULL DEFAULT '{}',          -- classificados pelo sistema e confirmados pelo dono quando havia dúvida
  cidade          TEXT NOT NULL,
  uf              CHAR(2) NOT NULL,
  lat             DOUBLE PRECISION NOT NULL,
  lng             DOUBLE PRECISION NOT NULL,
  raio_km         INTEGER NOT NULL DEFAULT 200 CHECK (raio_km BETWEEN 1 AND 3000),
  -- Disponibilidade própria de cada veículo: livre a partir de uma data (NULL = agora), menos nos dias bloqueados.
  disponivel_em   DATE,
  indisponiveis   TEXT[] NOT NULL DEFAULT '{}',          -- datas 'AAAA-MM-DD' (texto, como o resto do sistema trata datas)
  status          TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'pausado', 'removido')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS veiculos_dono ON veiculos (dono_id, status);

-- Anúncio de frete pode usar um veículo cadastrado (e então herda segmento, carga e disponibilidade dele).
ALTER TABLE anuncios ADD COLUMN IF NOT EXISTS veiculo_id BIGINT REFERENCES veiculos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS anuncios_veiculo ON anuncios (veiculo_id);
