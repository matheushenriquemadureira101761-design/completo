// Decide qual tela abrir conforme a situação que o servidor devolve em GET /me.
// O plano Gratuito é para sempre: depois do teste ou de um vencimento a pessoa não é barrada, só volta ao Gratuito.
export function telaDaSituacao(situacao) {
  switch (situacao?.estado) {
    case 'teste': case 'teste_terminou': case 'ativa': case 'vence_hoje': case 'atrasada': case 'pausada': return '/inicio';
    default: return '/entrada';
  }
}
