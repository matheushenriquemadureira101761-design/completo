-- AGROVINC - caixa de notificacoes, favoritos e auditoria das acoes da equipe.

-- Tudo o que vira aviso no celular tambem fica guardado aqui, para a pessoa ver depois (e nao perder por estar sem push).
CREATE TABLE IF NOT EXISTS notificacoes (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  tipo        TEXT NOT NULL,
  titulo      TEXT NOT NULL,
  corpo       TEXT NOT NULL DEFAULT '',
  dados       JSONB NOT NULL DEFAULT '{}',
  lida_em     TIMESTAMPTZ,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS notificacoes_usuario ON notificacoes (usuario_id, id DESC);
CREATE INDEX IF NOT EXISTS notificacoes_nao_lidas ON notificacoes (usuario_id) WHERE lida_em IS NULL;

CREATE TABLE IF NOT EXISTS favoritos (
  usuario_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  anuncio_id  BIGINT NOT NULL REFERENCES anuncios(id) ON DELETE CASCADE,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (usuario_id, anuncio_id)
);
CREATE INDEX IF NOT EXISTS favoritos_usuario ON favoritos (usuario_id, criado_em DESC);

-- Quem fez o que no painel da equipe (o painel usa uma chave compartilhada, entao guardamos a acao e o IP).
CREATE TABLE IF NOT EXISTS auditoria_equipe (
  id          BIGSERIAL PRIMARY KEY,
  metodo      TEXT NOT NULL,
  caminho     TEXT NOT NULL,
  alvo        TEXT,
  detalhe     JSONB NOT NULL DEFAULT '{}',
  ip          TEXT,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auditoria_equipe_data ON auditoria_equipe (criado_em DESC);

-- "Avise-me quando algum motorista passar perto de mim": a pessoa guarda uma cidade e um raio; quando uma rota nova combina, chega push.
CREATE TABLE IF NOT EXISTS alertas_estrada (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  BIGINT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  cidade      TEXT NOT NULL,
  uf          CHAR(2) NOT NULL,
  raio_km     INTEGER NOT NULL DEFAULT 80 CHECK (raio_km BETWEEN 10 AND 300),
  carga       TEXT,                                   -- opcional: so avisar se o veiculo aceita este tipo de carga
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (usuario_id, cidade, uf)
);
CREATE INDEX IF NOT EXISTS alertas_estrada_usuario ON alertas_estrada (usuario_id);
