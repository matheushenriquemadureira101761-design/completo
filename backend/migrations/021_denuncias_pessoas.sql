-- AGROVINC — denunciar uma PESSOA a partir do chat (exigência da Apple, regra 1.2: quem usa precisa conseguir
-- avisar a equipe sobre mensagens ofensivas, golpe ou assédio). Fica ao lado das denúncias de anúncio.
CREATE TABLE IF NOT EXISTS denuncias_pessoas (
  id              BIGSERIAL PRIMARY KEY,
  denunciado_id   BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  denunciante_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  conversa_id     BIGINT REFERENCES conversas(id) ON DELETE SET NULL,   -- de onde veio (a equipe lê só o trecho recente desta conversa)
  motivo          TEXT NOT NULL CHECK (motivo IN ('golpe', 'proibido', 'ofensivo', 'falso', 'outro')),
  detalhe         TEXT NOT NULL DEFAULT '' CHECK (char_length(detalhe) <= 500),
  status          TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'procedente', 'improcedente')),
  acao            TEXT,
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolvido_em    TIMESTAMPTZ,
  CHECK (denunciado_id <> denunciante_id)
);
-- Uma denúncia aberta por par de pessoas (não dá para inundar a fila da equipe).
CREATE UNIQUE INDEX IF NOT EXISTS denuncias_pessoas_aberta ON denuncias_pessoas (denunciante_id, denunciado_id) WHERE status = 'aberta';
CREATE INDEX IF NOT EXISTS denuncias_pessoas_fila ON denuncias_pessoas (status, criado_em);
