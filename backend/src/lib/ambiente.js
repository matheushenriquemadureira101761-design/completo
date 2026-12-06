// Confere se o servidor está configurado de forma segura antes de subir em produção. Função pura.
export function problemasDeAmbiente(env = process.env) {
  if ((env.NODE_ENV || '') !== 'production') return [];
  const p = [];
  if (!env.SEGREDO_SERVIDOR || env.SEGREDO_SERVIDOR === 'troque-este-segredo-em-producao' || env.SEGREDO_SERVIDOR.length < 24) p.push('SEGREDO_SERVIDOR precisa ser uma frase longa e aleatória (24+ caracteres).');
  if (env.MODO_TESTE === 'true') p.push('MODO_TESTE precisa estar desligado (ele mostra códigos de acesso e simula pagamentos).');
  if (!env.DATABASE_URL) p.push('DATABASE_URL não foi definida.');
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 20) p.push('ADMIN_TOKEN (chave do painel da equipe) precisa ter 20+ caracteres.');
  if (!env.WHATSAPP_TOKEN) p.push('WHATSAPP_TOKEN não foi definido: os códigos de acesso não chegariam às pessoas.');
  if (!env.FOTOS_S3_BUCKET) p.push('FOTOS_S3_BUCKET não foi definido: as fotos ficariam no disco do servidor e somem em novas versões.');
  if (!env.ROTAS_URL || env.ROTAS_URL.includes('router.project-osrm.org')) p.push('ROTAS_URL aponta para o servidor público de demonstração (ou não existe). Use o seu próprio serviço de rotas.');
  return p;
}
