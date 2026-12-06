-- AGROVINC — chat interno com conversas e mensagens guardadas no servidor.
-- Cada conversa nasce de um anúncio (e, quando houver, do pedido que originou o contato). Só os dois participantes enxergam.
CREATE TABLE IF NOT EXISTS conversas (
  id              BIGSERIAL PRIMARY KEY,
  anuncio_id      BIGINT REFERENCES anuncios(id) ON DELETE SET NULL,
  orcamento_id    BIGINT REFERENCES orcamentos(id) ON DELETE SET NULL,   -- pedido mais recente ligado à conversa
  contratante_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  fornecedor_id   BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo          TEXT NOT NULL,                                          -- título do anúncio no momento da conversa
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultima_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (contratante_id <> fornecedor_id)
);
-- Uma conversa por anúncio e por contratante (pedir de novo reaproveita a mesma conversa).
CREATE UNIQUE INDEX IF NOT EXISTS conversas_unica ON conversas (anuncio_id, contratante_id) WHERE anuncio_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS conversas_contratante ON conversas (contratante_id, ultima_em DESC);
CREATE INDEX IF NOT EXISTS conversas_fornecedor ON conversas (fornecedor_id, ultima_em DESC);

CREATE TABLE IF NOT EXISTS chat_mensagens (
  id           BIGSERIAL PRIMARY KEY,
  conversa_id  BIGINT NOT NULL REFERENCES conversas(id) ON DELETE CASCADE,
  autor_id     BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,        -- NULL = aviso do sistema
  tipo         TEXT NOT NULL DEFAULT 'texto' CHECK (tipo IN ('texto', 'sistema')),
  corpo        TEXT NOT NULL CHECK (char_length(corpo) BETWEEN 1 AND 1000),
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lida_em      TIMESTAMPTZ                                                -- quando o outro participante abriu
);
CREATE INDEX IF NOT EXISTS chat_mensagens_conversa ON chat_mensagens (conversa_id, id);

-- Mensagens barradas pelo filtro de contato: não chegam ao destinatário, ficam aqui para a equipe revisar falsos positivos.
CREATE TABLE IF NOT EXISTS chat_bloqueadas (
  id           BIGSERIAL PRIMARY KEY,
  conversa_id  BIGINT REFERENCES conversas(id) ON DELETE CASCADE,
  autor_id     BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  corpo        TEXT NOT NULL,
  motivo       TEXT NOT NULL,
  situacao     TEXT NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente', 'confirmada', 'falso_positivo')),
  criado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS chat_bloqueadas_situacao ON chat_bloqueadas (situacao, criado_em DESC);
