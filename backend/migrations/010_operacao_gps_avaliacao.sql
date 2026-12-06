-- AGROVINC — ciclo da operação, localização compartilhada pelo motorista e avaliações ligadas à operação concluída.
-- Estados desta etapa: contratado, em_andamento, aguardando_confirmacao, concluido (ou cancelado antes de começar).
-- Prazo automático e contestação ainda dependem de decisão do dono do projeto e NÃO existem aqui.
ALTER TABLE operacoes DROP CONSTRAINT IF EXISTS operacoes_estado_check;
ALTER TABLE operacoes ADD CONSTRAINT operacoes_estado_check
  CHECK (estado IN ('contratado', 'em_andamento', 'aguardando_confirmacao', 'concluido', 'cancelado'));
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS iniciada_em       TIMESTAMPTZ;
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS entregue_em       TIMESTAMPTZ;   -- o motorista informou a entrega
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS concluida_em      TIMESTAMPTZ;   -- quem contratou confirmou o recebimento
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS cancelada_em      TIMESTAMPTZ;
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS compartilha_gps   BOOLEAN NOT NULL DEFAULT FALSE;  -- o motorista autorizou ao iniciar
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS dias_bloqueados   TEXT[] NOT NULL DEFAULT '{}';    -- datas que esta operação ocupou na agenda do veículo

-- Pontos de localização enviados pelo motorista enquanto a operação está em andamento (guardamos só os mais recentes).
CREATE TABLE IF NOT EXISTS operacao_localizacoes (
  id           BIGSERIAL PRIMARY KEY,
  operacao_id  BIGINT NOT NULL REFERENCES operacoes(id) ON DELETE CASCADE,
  lat          DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng          DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN -180 AND 180),
  precisao_m   INTEGER,
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS operacao_localizacoes_op ON operacao_localizacoes (operacao_id, id DESC);

-- Avaliacao do contratante para o prestador continua em "avaliacoes" (agora também guarda a operação).
ALTER TABLE avaliacoes ADD COLUMN IF NOT EXISTS operacao_id BIGINT REFERENCES operacoes(id) ON DELETE SET NULL;
-- Avaliacao do prestador para o contratante: nova, uma por operação.
CREATE TABLE IF NOT EXISTS avaliacoes_contratantes (
  id           BIGSERIAL PRIMARY KEY,
  operacao_id  BIGINT UNIQUE REFERENCES operacoes(id) ON DELETE SET NULL,
  avaliador_id BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  avaliado_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  nota         SMALLINT NOT NULL CHECK (nota BETWEEN 1 AND 5),
  comentario   TEXT CHECK (char_length(comentario) <= 500),
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS avaliacoes_contratantes_avaliado ON avaliacoes_contratantes (avaliado_id);
