-- AGROVINC — Básico de cortesia dado pela equipe (por pessoa, até uma data), ao lado do Pró (pro_ate).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS basico_ate DATE;
