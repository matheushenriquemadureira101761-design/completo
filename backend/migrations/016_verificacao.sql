-- Verificacao de identidade: o documento fica guardado no banco (nunca em pasta publica) e so a equipe ve.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS verificado_em TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS documentos_identidade (
  id BIGSERIAL PRIMARY KEY,
  usuario_id BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('cnh', 'rg', 'cnpj', 'crlv')),
  documento BYTEA,
  mime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'recusada')),
  motivo TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  analisado_em TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS docs_identidade_uma_pendente ON documentos_identidade (usuario_id) WHERE status = 'pendente';
