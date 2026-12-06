-- Entrar com senha: depois de 5 erros seguidos, a conta fica 15 minutos sem aceitar senha (o código continua valendo).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_erros INTEGER NOT NULL DEFAULT 0;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS senha_bloqueada_ate TIMESTAMPTZ;
