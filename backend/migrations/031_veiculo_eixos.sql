-- Caminhões, carretas e conjuntos: quantos eixos tem (opcional).
ALTER TABLE veiculos ADD COLUMN IF NOT EXISTS eixos SMALLINT CHECK (eixos IS NULL OR eixos BETWEEN 2 AND 12);
