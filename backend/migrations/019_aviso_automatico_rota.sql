-- Aviso automatico de motorista passando perto da cidade do cadastro.
-- aviso_rota: NULL = ainda nao perguntamos (recebe; o primeiro aviso explica e pergunta), 'sim' = quer continuar, 'nao' = parou.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS aviso_rota TEXT CHECK (aviso_rota IN ('sim', 'nao'));
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS aviso_rota_em TIMESTAMPTZ;
