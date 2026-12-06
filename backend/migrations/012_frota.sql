-- AGROVINC - Gestao de frotas (Plano Pro). Opcional: quem nao usa nao ve nada disso.
-- O Pro ainda nao tem preco nem contratacao no app: por enquanto a equipe libera o Pro por uma data (pro_ate).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS pro_ate DATE;

-- Equipe de uma frota: o dono (Pro) convida pessoas que ja tem conta. Cada uma tem uma funcao e precisa aceitar o convite.
CREATE TABLE IF NOT EXISTS frota_membros (
  id             BIGSERIAL PRIMARY KEY,
  dono_id        BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  usuario_id     BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  papel          TEXT NOT NULL CHECK (papel IN ('gestor', 'motorista')),
  status         TEXT NOT NULL DEFAULT 'convidado' CHECK (status IN ('convidado', 'ativo', 'recusado', 'removido')),
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  respondido_em  TIMESTAMPTZ,
  UNIQUE (dono_id, usuario_id),
  CHECK (dono_id <> usuario_id)
);
CREATE INDEX IF NOT EXISTS frota_membros_usuario ON frota_membros (usuario_id, status);

-- Motorista padrao do veiculo e motorista designado da operacao (nao muda o cadastro individual "Meus veiculos").
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS motorista_id BIGINT REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE operacoes ADD COLUMN IF NOT EXISTS motorista_id BIGINT REFERENCES usuarios(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS operacoes_motorista ON operacoes (motorista_id) WHERE motorista_id IS NOT NULL;
