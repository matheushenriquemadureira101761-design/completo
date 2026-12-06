-- Chat: foto e voz (guardadas no banco, so saem por rota autenticada dos participantes) e chave de envio
-- (se o app reenviar uma mensagem por falta de sinal, o servidor nao duplica).
ALTER TABLE chat_mensagens DROP CONSTRAINT IF EXISTS chat_mensagens_tipo_check;
ALTER TABLE chat_mensagens ADD CONSTRAINT chat_mensagens_tipo_check CHECK (tipo IN ('texto', 'sistema', 'foto', 'voz'));
ALTER TABLE chat_mensagens ADD COLUMN IF NOT EXISTS chave_envio TEXT;
ALTER TABLE chat_mensagens ADD COLUMN IF NOT EXISTS midia BYTEA;
ALTER TABLE chat_mensagens ADD COLUMN IF NOT EXISTS midia_mime TEXT;
ALTER TABLE chat_mensagens ADD COLUMN IF NOT EXISTS duracao_seg INT;
CREATE UNIQUE INDEX IF NOT EXISTS chat_mensagens_chave_unica ON chat_mensagens (conversa_id, autor_id, chave_envio) WHERE chave_envio IS NOT NULL;
