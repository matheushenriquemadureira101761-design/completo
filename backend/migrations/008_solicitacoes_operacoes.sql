-- AGROVINC — solicitação objetiva (origem, destino, data, carga), proposta e operação.
-- Evolui a tabela "orcamentos" que já existia: nada é apagado e o fluxo antigo continua valendo.
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS origem_cidade     TEXT;
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS origem_uf         CHAR(2);
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS destino_cidade    TEXT;
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS destino_uf        CHAR(2);
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS carga             TEXT;                 -- tipo de carga (lib/veiculos.js)
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS data_fim          DATE;                 -- fim do período, quando não é um dia só
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS veiculo_id        BIGINT REFERENCES veiculos(id) ON DELETE SET NULL;
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS proposta_centavos INTEGER CHECK (proposta_centavos IS NULL OR proposta_centavos > 0);
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS proposta_mensagem TEXT CHECK (char_length(proposta_mensagem) <= 400);
ALTER TABLE orcamentos ADD COLUMN IF NOT EXISTS proposta_em       TIMESTAMPTZ;

-- Novo estado: "proposta" (o fornecedor mandou um valor e espera a resposta de quem pediu).
ALTER TABLE orcamentos DROP CONSTRAINT IF EXISTS orcamentos_status_check;
ALTER TABLE orcamentos ADD CONSTRAINT orcamentos_status_check
  CHECK (status IN ('enviado', 'respondido', 'proposta', 'fechado', 'recusado', 'cancelado'));

-- Operação: nasce quando uma proposta é aceita (ou um negócio é fechado). Guarda uma "foto" do combinado.
-- Por ora só existe o estado "contratado"; início, GPS, entrega e avaliação entram em etapas seguintes.
CREATE TABLE IF NOT EXISTS operacoes (
  id              BIGSERIAL PRIMARY KEY,
  orcamento_id    BIGINT UNIQUE REFERENCES orcamentos(id) ON DELETE SET NULL,
  anuncio_id      BIGINT REFERENCES anuncios(id) ON DELETE SET NULL,
  contratante_id  BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  prestador_id    BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  veiculo_id      BIGINT REFERENCES veiculos(id) ON DELETE SET NULL,
  titulo          TEXT NOT NULL,
  origem_cidade   TEXT,
  origem_uf       CHAR(2),
  destino_cidade  TEXT,
  destino_uf      CHAR(2),
  carga           TEXT,
  data_servico    DATE,
  data_fim        DATE,
  valor_centavos  INTEGER CHECK (valor_centavos IS NULL OR valor_centavos > 0),
  estado          TEXT NOT NULL DEFAULT 'contratado' CHECK (estado IN ('contratado')),
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS operacoes_contratante ON operacoes (contratante_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS operacoes_prestador ON operacoes (prestador_id, criado_em DESC);
