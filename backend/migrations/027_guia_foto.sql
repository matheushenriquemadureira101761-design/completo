-- Foto da empresa no Guia (endereço https de uma imagem; opcional).
ALTER TABLE guia_empresas ADD COLUMN IF NOT EXISTS foto TEXT NOT NULL DEFAULT '';
