-- Na Estrada: o veículo passa a ser opcional e a rota diz o que leva (cargas gerais, agronegócio ou os dois).
ALTER TABLE rotas_estrada ALTER COLUMN veiculo_id DROP NOT NULL;
ALTER TABLE rotas_estrada ADD COLUMN IF NOT EXISTS segmentos TEXT NOT NULL DEFAULT 'ambos' CHECK (segmentos IN ('cargas_gerais', 'agronegocio', 'ambos'));
