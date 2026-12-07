-- E-mail comercial público da empresa no Guia (opcional).
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
