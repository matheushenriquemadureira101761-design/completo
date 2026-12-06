-- AGROVINC — configurações que a equipe muda pelo painel, sem precisar de uma versão nova do app (aparência agora; textos e regras depois).
CREATE TABLE IF NOT EXISTS configuracoes (
  chave          TEXT PRIMARY KEY,
  valor          JSONB NOT NULL,
  atualizado_em  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
