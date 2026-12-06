-- AGROVINC — Guia da região: empresas e serviços do campo cadastrados À MÃO pela equipe, a partir de informação pública e comercial.
-- Começa VAZIO (nada de exemplo). Não existe envio de mensagem, convite ou aviso para essas empresas; o app só mostra a lista.
-- A empresa pode pedir, pelo app, para reivindicar, corrigir ou remover o cadastro; a equipe decide no painel.
CREATE TABLE IF NOT EXISTS guia_empresas (
  id          BIGSERIAL PRIMARY KEY,
  nome        TEXT NOT NULL CHECK (char_length(nome) BETWEEN 2 AND 120),
  tipo        TEXT NOT NULL CHECK (tipo IN ('oficina', 'drone', 'aviacao', 'guincho', 'revenda', 'transportadora', 'locacao', 'outro')),
  servicos    TEXT NOT NULL DEFAULT '' CHECK (char_length(servicos) <= 300),
  cidade      TEXT NOT NULL,
  uf          CHAR(2) NOT NULL,
  endereco    TEXT NOT NULL DEFAULT '' CHECK (char_length(endereco) <= 200),
  telefone    TEXT NOT NULL DEFAULT '' CHECK (telefone ~ '^[0-9]{0,13}$'),   -- só dígitos, telefone COMERCIAL público
  cnpj        TEXT NOT NULL DEFAULT '' CHECK (cnpj ~ '^([0-9]{14})?$'),
  fonte       TEXT NOT NULL DEFAULT '' CHECK (char_length(fonte) <= 200),     -- de onde a equipe tirou a informação (só a equipe vê)
  visivel     BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS guia_empresas_busca ON guia_empresas (uf, cidade, tipo) WHERE visivel;

CREATE TABLE IF NOT EXISTS guia_pedidos (
  id          BIGSERIAL PRIMARY KEY,
  empresa_id  BIGINT NOT NULL REFERENCES guia_empresas(id) ON DELETE CASCADE,
  usuario_id  BIGINT REFERENCES usuarios(id) ON DELETE SET NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('minha', 'corrigir', 'remover')),
  mensagem    TEXT NOT NULL DEFAULT '' CHECK (char_length(mensagem) <= 500),
  status      TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'resolvido')),
  criado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolvido_em TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS guia_pedidos_abertos ON guia_pedidos (status, criado_em);
