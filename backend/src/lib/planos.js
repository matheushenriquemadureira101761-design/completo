// Planos da AGROVINC. Função pura: o servidor decide o que cada plano pode — esconder botão no app não basta.
//
// DECIDIDO pelo dono:
//   Gratuito: PARA SEMPRE (não existe mais "acesso pausado"). 3 ofertas ativas + 3 pedidos ativos por conta
//             (cargas abertas, "Preciso de…" e pedidos de transporte contam juntos); sem WhatsApp do anunciante (só o chat interno).
//   Básico:   R$ 44,90/mês. Libera o WhatsApp, o acompanhamento da carga por GPS e a calculadora de frete; sem gestão de frotas.
//   Pró:      R$ 119,90/mês. Gestão de frotas (opcional) para operações maiores; hoje liberado pela equipe.
// Limites do Básico e do Pró: sem limite aplicado (`null`).

// Foto e voz no chat valem no plano Gratuito (decisão do dono, 02/12/2026). Em foto/áudio não dá para barrar número de telefone
// como no texto; se um dia quiser proteger a venda do WhatsApp, troque para false (aí só o Básico em diante envia).
export const MIDIA_NO_GRATUITO = true;

// Nos 7 primeiros dias a pessoa nova usa as vantagens do Básico (WhatsApp, GPS, calculadora, sem limite de anúncios).
// No 8º dia ela volta ao Gratuito, sem perder nada. Para o teste valer só o Gratuito, troque para false.
export const TESTE_LIBERA_BASICO = true;

export const PLANOS = {
  gratuito: { nome: 'Gratuito', limites: { ofertasAtivas: 3, pedidosAtivos: 3 }, whatsapp: false, gps: false, calculadora: false, frota: false },
  basico: { nome: 'Básico', limites: { ofertasAtivas: null, pedidosAtivos: null }, whatsapp: true, gps: true, calculadora: true, frota: false },
  pro: { nome: 'Pró', limites: { ofertasAtivas: null, pedidosAtivos: null }, whatsapp: true, gps: true, calculadora: true, frota: true },
};

/** Quem paga (em dia, vencendo hoje ou na tolerância de atraso) ou está nos 7 dias de teste fica no Básico; os demais, no Gratuito. */
export function planoDaSituacao(situacao, { testeLiberaBasico = TESTE_LIBERA_BASICO } = {}) {
  const estado = situacao?.estado;
  if (['ativa', 'vence_hoje', 'atrasada'].includes(estado)) return 'basico';
  if (estado === 'teste' && testeLiberaBasico) return 'basico';
  return 'gratuito';
}

export const podeUsarCalculadora = (plano) => Boolean(PLANOS[plano]?.calculadora);
export const podeVerWhatsApp = (plano) => Boolean(PLANOS[plano]?.whatsapp);

/** Quantas vagas ainda restam num limite (null = sem limite). */
export function vagasRestantes(plano, tipo, emUso) {
  const limite = PLANOS[plano]?.limites?.[tipo];
  return limite == null ? null : Math.max(limite - emUso, 0);
}

/** "Marta Silva — Transportadora — Nova Xavantina-MT". Sem ocupação, ela simplesmente não aparece. */
export function linhaDoPerfil({ nome, profissao, cidade, uf }) {
  return [String(nome ?? '').trim(), String(profissao ?? '').trim(), cidade && uf ? `${cidade}-${uf}` : ''].filter(Boolean).join(' — ');
}
