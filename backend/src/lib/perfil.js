import { ErroApp } from './erros.js';

// A conta é uma só, mas cada pessoa escolhe o que faz na plataforma: "oferece" (motorista, empresa, prestador) e/ou "precisa" (quem contrata).
// Funções que só fazem sentido para um dos lados ficam fechadas para o outro, com aviso claro de como liberar (Minha conta → Meu perfil).
const TEXTO = {
  oferece: 'Esta função é para quem oferece serviço (motorista, empresa ou prestador). Se é o seu caso, mude o seu perfil em Minha conta.',
  precisa: 'Esta função é para quem precisa de serviço ou frete. Se é o seu caso, mude o seu perfil em Minha conta.',
};

export function exigirPerfil(usuario, lado) {
  const ok = lado === 'oferece' ? usuario.fornecedor : usuario.contratante;
  if (!ok) throw new ErroApp(403, TEXTO[lado], lado === 'oferece' ? 'perfil_oferece' : 'perfil_precisa');
}

/** 'oferece' | 'precisa' | 'ambos' → flags do banco. Vazio = os dois (compatibilidade). */
export function flagsDoPerfil(perfil) {
  if (perfil === undefined || perfil === null || perfil === '' || perfil === 'ambos') return { contratante: true, fornecedor: true };
  if (perfil === 'oferece' || perfil === 'fornecedor') return { contratante: false, fornecedor: true };
  if (perfil === 'precisa' || perfil === 'contratante') return { contratante: true, fornecedor: false };
  throw new ErroApp(400, 'Escolha o que você quer fazer: oferecer serviço, precisar de serviço ou os dois.', 'perfil');
}
