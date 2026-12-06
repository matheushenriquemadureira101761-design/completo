-- AGROVINC - Na Estrada (rota/disponibilidade do motorista, com validade) e Retorno Inteligente (cargas abertas que combinam).
-- Nada aqui guarda GPS: a rota publicada tem so cidades e data.

-- Rota que o motorista publica rapidamente: de onde sai, para onde vai, quando, com qual veiculo.
CREATE TABLE IF NOT EXISTS rotas_estrada (
  id              BIGSERIAL PRIMARY KEY,
  usuario_id      BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  veiculo_id      BIGINT NOT NULL REFERENCES veiculos(id) ON DELETE CASCADE,
  origem_cidade   TEXT NOT NULL,
  origem_uf       CHAR(2) NOT NULL,
  destino_cidade  TEXT NOT NULL,
  destino_uf      CHAR(2) NOT NULL,
  saida           DATE NOT NULL,
  expira_em       DATE NOT NULL,                       -- depois desta data a rota some sozinha das buscas
  desvio_km       INTEGER NOT NULL DEFAULT 50 CHECK (desvio_km BETWEEN 0 AND 500),
  status          TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'cancelada')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS rotas_estrada_busca ON rotas_estrada (status, expira_em);
CREATE INDEX IF NOT EXISTS rotas_estrada_dono ON rotas_estrada (usuario_id, criado_em DESC);

-- Carga aberta: demanda de transporte publicada por quem precisa (nao e um anuncio, e um pedido a quem estiver passando).
CREATE TABLE IF NOT EXISTS pedidos_carga (
  id              BIGSERIAL PRIMARY KEY,
  contratante_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  carga           TEXT NOT NULL,                       -- tipo de carga (lib/veiculos.js)
  peso_kg         INTEGER CHECK (peso_kg IS NULL OR peso_kg > 0),
  origem_cidade   TEXT NOT NULL,
  origem_uf       CHAR(2) NOT NULL,
  destino_cidade  TEXT NOT NULL,
  destino_uf      CHAR(2) NOT NULL,
  data_desejada   DATE NOT NULL,
  data_fim        DATE,
  expira_em       DATE NOT NULL,
  status          TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'atendida', 'cancelada')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS pedidos_carga_busca ON pedidos_carga (status, expira_em);
CREATE INDEX IF NOT EXISTS pedidos_carga_dono ON pedidos_carga (contratante_id, criado_em DESC);

-- O motorista diz "levo essa carga" com um valor; quem publicou a carga decide (confirmacao humana dos dois lados).
CREATE TABLE IF NOT EXISTS interesses_carga (
  id                BIGSERIAL PRIMARY KEY,
  pedido_carga_id   BIGINT NOT NULL REFERENCES pedidos_carga(id) ON DELETE CASCADE,
  transportador_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  veiculo_id        BIGINT REFERENCES veiculos(id) ON DELETE SET NULL,
  rota_id           BIGINT REFERENCES rotas_estrada(id) ON DELETE SET NULL,
  valor_centavos    INTEGER NOT NULL CHECK (valor_centavos > 0),
  status            TEXT NOT NULL DEFAULT 'enviada' CHECK (status IN ('enviada', 'aceita', 'recusada', 'cancelada')),
  criado_em         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pedido_carga_id, transportador_id)
);
CREATE INDEX IF NOT EXISTS interesses_carga_transportador ON interesses_carga (transportador_id, criado_em DESC);

-- Conversa tambem pode nascer de uma carga aberta (e nao so de um anuncio).
ALTER TABLE conversas ADD COLUMN IF NOT EXISTS pedido_carga_id BIGINT REFERENCES pedidos_carga(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS conversas_da_carga ON conversas (pedido_carga_id, fornecedor_id) WHERE pedido_carga_id IS NOT NULL;

-- Operacao pode nascer de uma carga aceita; guarda a conversa para os avisos.
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS pedido_carga_id BIGINT REFERENCES pedidos_carga(id) ON DELETE SET NULL;
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS conversa_id     BIGINT REFERENCES conversas(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS operacoes_da_carga ON operacoes (pedido_carga_id) WHERE pedido_carga_id IS NOT NULL;

-- Uma avaliacao por operacao, mesmo quando a operacao nao veio de um pedido de orcamento.
CREATE UNIQUE INDEX IF NOT EXISTS avaliacoes_por_operacao ON avaliacoes (operacao_id) WHERE operacao_id IS NOT NULL;
