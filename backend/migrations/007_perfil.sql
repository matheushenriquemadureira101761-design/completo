-- AGROVINC — perfil: ocupação (aparece ao lado do nome), CNPJ opcional e telefone de contato opcional.
-- O CPF nunca é exposto: continua só na coluna "documento", usada no pagamento.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS profissao TEXT CHECK (profissao IS NULL OR char_length(profissao) <= 40);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS cnpj      TEXT;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefone  TEXT;
