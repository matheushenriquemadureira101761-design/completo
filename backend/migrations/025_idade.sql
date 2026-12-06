-- Idade informada no cadastro: define o tamanho das letras e o guia de primeiros passos. Contas antigas ficam sem idade (nulo).
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS idade SMALLINT;
