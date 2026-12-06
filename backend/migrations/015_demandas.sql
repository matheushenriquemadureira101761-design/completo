-- AGROVINC - "Preciso de...": pedido aberto para maquinas, implementos e servicos (o produtor publica, quem tem responde).
CREATE TABLE IF NOT EXISTS demandas (
  id              BIGSERIAL PRIMARY KEY,
  contratante_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  categoria       TEXT NOT NULL CHECK (categoria IN ('maquinas', 'implementos', 'servicos')),
  titulo          TEXT NOT NULL CHECK (char_length(titulo) BETWEEN 5 AND 80),
  descricao       TEXT NOT NULL DEFAULT '' CHECK (char_length(descricao) <= 500),
  cidade          TEXT NOT NULL,
  uf              CHAR(2) NOT NULL,
  quantidade      INTEGER CHECK (quantidade IS NULL OR quantidade > 0),
  unidade         TEXT CHECK (unidade IN ('hectare', 'hora', 'dia', 'servico')),
  data_desejada   DATE NOT NULL,
  data_fim        DATE,
  expira_em       DATE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'atendida', 'cancelada')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((quantidade IS NULL) = (unidade IS NULL))
);
CREATE INDEX IF NOT EXISTS demandas_busca ON demandas (status, expira_em, categoria);
CREATE INDEX IF NOT EXISTS demandas_dono ON demandas (contratante_id, criado_em DESC);

-- Resposta de quem tem a maquina/servico: aponta para um anuncio dele e diz o valor.
CREATE TABLE IF NOT EXISTS propostas_demanda (
  id              BIGSERIAL PRIMARY KEY,
  demanda_id      BIGINT NOT NULL REFERENCES demandas(id) ON DELETE CASCADE,
  fornecedor_id   BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  anuncio_id      BIGINT NOT NULL REFERENCES anuncios(id) ON DELETE CASCADE,
  valor_centavos  INTEGER NOT NULL CHECK (valor_centavos > 0),
  mensagem        TEXT NOT NULL DEFAULT '' CHECK (char_length(mensagem) <= 300),
  status          TEXT NOT NULL DEFAULT 'enviada' CHECK (status IN ('enviada', 'aceita', 'recusada', 'cancelada')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (demanda_id, fornecedor_id)
);
CREATE INDEX IF NOT EXISTS propostas_demanda_fornecedor ON propostas_demanda (fornecedor_id, criado_em DESC);

-- O negocio fechado por demanda aponta para a demanda (alem do pedido de orcamento que a aceitacao cria).
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS demanda_id BIGINT REFERENCES demandas(id) ON DELETE SET NULL;
