/** Erro com mensagem que pode ir direto para a tela da pessoa. */
export class ErroApp extends Error {
  constructor(status, mensagem, codigo, extra = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
  }
}

/** Se o app informou o valor que a pessoa estava vendo, ele precisa bater com o valor atual (evita aceitar um preço que mudou na hora). */
export function conferirValorVisto(visto, atual) {
  if (visto === undefined || visto === null || visto === '') return;
  if (Number(visto) !== Number(atual)) throw new ErroApp(409, 'O valor mudou agora há pouco. Veja o novo valor e aceite de novo.', 'valor_mudou', { valorCentavos: Number(atual) });
}
