-- Relatos de problema enviados pelas pessoas pelo app (com o número do erro, quando houve um) para a equipe resolver.
CREATE TABLE IF NOT EXISTS relatos_erro (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  ip          TEXT,
  numero      INTEGER,
  codigo      TEXT,
  status_http INTEGER,
  mensagem    TEXT,
  tela        TEXT,
  plataforma  TEXT,
  versao_app  TEXT,
  descricao   TEXT NOT NULL DEFAULT '',
  situacao    TEXT NOT NULL DEFAULT 'novo' CHECK (situacao IN ('novo', 'resolvido')),
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS relatos_erro_situacao ON relatos_erro (situacao, criado_em DESC);
CREATE INDEX IF NOT EXISTS relatos_erro_numero ON relatos_erro (numero);
