// Modelos de mensagem. O `texto` de cada um é exatamente o que deve ser cadastrado na Meta
// (WhatsApp Manager → Modelos de mensagem), com as variáveis {{1}}, {{2}}... na mesma ordem.
// Os botões de link usam a URL base + {{1}} (o código do link pessoal de pagamento).

const corpo = (...valores) => ({ type: 'body', parameters: valores.map((v) => ({ type: 'text', text: String(v) })) });
const botaoLink = (sufixo, indice = 0) => ({ type: 'button', sub_type: 'url', index: String(indice), parameters: [{ type: 'text', text: String(sufixo) }] });

export const MODELOS = {
  codigo_acesso: {
    categoria: 'AUTHENTICATION', essencial: true,
    texto: '{{1}} é o seu código de acesso da AGROVINC. Por segurança, não compartilhe com ninguém.',
    botao: 'Copiar código (tipo "copiar código"; no Android pode ser "preencher automaticamente")',
    whatsapp: (v) => [corpo(v.codigo), botaoLink(v.codigo)],
    sms: (v) => `AGROVINC: seu código de acesso é ${v.codigo}. Não compartilhe.`,
    email: (v) => ({ assunto: `Seu código de acesso: ${v.codigo}`, texto: `Olá!\n\nSeu código de acesso da AGROVINC é ${v.codigo}.\nEle vale por ${v.validade} minutos. Não compartilhe com ninguém.\n\nSe não foi você que pediu, ignore este e-mail.` }),
  },
  boas_vindas_teste: {
    categoria: 'UTILITY', essencial: true,
    texto: 'Olá, {{1}}! Seu cadastro na AGROVINC foi feito.\n\nPor 7 dias, até {{2}}, você usa de graça as vantagens do plano Básico: WhatsApp, GPS e calculadora de frete, sem cartão e sem cobrança. Depois disso, você continua no plano Gratuito, sem perder nada.\n\nQualquer dúvida, é só responder esta mensagem.',
    botao: 'Abrir o app → link fixo: {URL_SITE}/app',
    whatsapp: (v) => [corpo(v.nome, v.ate)],
    email: (v) => ({ assunto: 'Seu teste grátis de 7 dias começou', texto: `Olá, ${v.nome}!\n\nSeu cadastro na AGROVINC foi feito. Até ${v.ate} você usa de graça as vantagens do plano Básico, sem cartão e sem cobrança. Depois disso, continua no plano Gratuito, sem perder nada.` }),
  },
  teste_faltam_2_dias: {
    categoria: 'UTILITY',
    texto: '{{1}}, faltam 2 dias para acabar o seu teste do plano Básico na AGROVINC (vai até {{2}}).\nDepois disso você continua no plano Gratuito. Para manter o WhatsApp, o GPS e a calculadora de frete, assine o Básico por R$ {{3}} por mês, direto no app.',
    botao: '(sem botão: a assinatura é feita dentro do app, pela loja)',
    whatsapp: (v) => [corpo(v.nome, v.ate, v.valor)],
    email: (v) => ({ assunto: 'Faltam 2 dias para acabar o seu teste do plano Básico', texto: `${v.nome}, seu teste do plano Básico vai até ${v.ate}.\nDepois disso você continua no plano Gratuito. Para manter o WhatsApp, o GPS e a calculadora: Básico por R$ ${v.valor} por mês, direto no app.` }),
    push: (v) => ({ titulo: 'Seu teste do Básico termina em 2 dias', corpo: `O teste vai até ${v.ate}. Depois, você continua no plano Gratuito. Toque para ver os planos.` }),
  },
  teste_ultimo_dia: {
    categoria: 'UTILITY',
    texto: '{{1}}, hoje é o último dia do seu teste do plano Básico. Amanhã você continua no plano Gratuito, sem o WhatsApp, o GPS e a calculadora.\nPara manter, assine o Básico direto no app.',
    botao: '(sem botão: a assinatura é feita dentro do app, pela loja)',
    whatsapp: (v) => [corpo(v.nome)],
    email: (v) => ({ assunto: 'Hoje é o último dia do seu teste do plano Básico', texto: `${v.nome}, amanhã você continua no plano Gratuito, sem o WhatsApp, o GPS e a calculadora.\nPara manter, assine o Básico direto no app.` }),
    push: () => ({ titulo: 'Hoje é o último dia do teste do Básico', corpo: 'Amanhã você continua no plano Gratuito. Toque para ver os planos.' }),
  },
  teste_terminou: {
    categoria: 'UTILITY',
    texto: '{{1}}, seu teste do plano Básico terminou e você continua no plano Gratuito. Seus anúncios e contatos continuam guardados.\nPara voltar a usar o WhatsApp, o GPS e a calculadora de frete, é só assinar o Básico no app.',
    botao: '(sem botão: a assinatura é feita dentro do app, pela loja)',
    whatsapp: (v) => [corpo(v.nome)],
    email: (v) => ({ assunto: 'Seu teste do plano Básico terminou', texto: `${v.nome}, você continua no plano Gratuito. Para voltar a usar o WhatsApp, o GPS e a calculadora, assine o Básico no app.` }),
    push: () => ({ titulo: 'Seu teste do Básico terminou', corpo: 'Você continua no plano Gratuito. Toque para ver os planos.' }),
  },
  pesquisa_satisfacao: {
    categoria: 'UTILITY',
    texto: 'Uma pergunta rápida, só se quiser responder: como foi sua semana na AGROVINC, {{1}}?\nResponda com uma nota de 1 a 5. Se quiser, conte também o que faltou.',
    botao: '(sem botão: a pessoa responde com texto)',
    whatsapp: (v) => [corpo(v.nome)],
  },
  lembrete_vencimento: {
    categoria: 'UTILITY',
    texto: 'Olá, {{1}}! Sua assinatura AGROVINC (R$ {{2}}) vence amanhã, {{3}}.\nSe quiser, já pode deixar paga pelo botão abaixo.',
    botao: 'Pagar → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome, v.valor, v.data), botaoLink(v.link)],
    email: (v) => ({ assunto: `Sua assinatura vence amanhã (${v.data})`, texto: `${v.nome}, sua assinatura de R$ ${v.valor} vence amanhã, ${v.data}.\nPague por aqui: ${v.url}` }),
    push: (v) => ({ titulo: 'Sua assinatura vence amanhã', corpo: `O vencimento é amanhã, ${v.data}.` }),
  },
  vencimento_hoje: {
    categoria: 'UTILITY',
    texto: '{{1}}, hoje é o dia do vencimento da sua assinatura AGROVINC (R$ {{2}}). Toque abaixo para pagar com Pix ou cartão.',
    botao: 'Pagar agora → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome, v.valor), botaoLink(v.link)],
    email: (v) => ({ assunto: 'Sua assinatura vence hoje', texto: `${v.nome}, hoje vence sua assinatura de R$ ${v.valor}. Pague por aqui: ${v.url}` }),
    push: () => ({ titulo: 'Sua assinatura vence hoje', corpo: 'Hoje é o dia do vencimento da sua assinatura.' }),
  },
  cobranca_atrasada: {
    categoria: 'UTILITY',
    texto: '{{1}}, sua assinatura venceu ontem. Pague até {{2}} para não voltar ao plano Gratuito.',
    botao: 'Pagar agora → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome, v.data), botaoLink(v.link)],
    email: (v) => ({ assunto: 'Sua assinatura venceu', texto: `${v.nome}, pague até ${v.data} para não voltar ao plano Gratuito: ${v.url}` }),
    push: () => ({ titulo: 'Sua assinatura venceu', corpo: 'Venceu ontem. Em 2 dias você volta ao plano Gratuito.' }),
  },
  ultimo_aviso: {
    categoria: 'UTILITY',
    texto: 'Último aviso, {{1}}: amanhã, {{2}}, você volta ao plano Gratuito da AGROVINC. Pague hoje para manter as vantagens do Básico.',
    botao: 'Pagar agora → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome, v.data), botaoLink(v.link)],
    email: (v) => ({ assunto: 'Último aviso: amanhã você volta ao plano Gratuito', texto: `${v.nome}, pague hoje para manter as vantagens do Básico: ${v.url}` }),
    push: () => ({ titulo: 'Amanhã você volta ao plano Gratuito', corpo: 'A assinatura venceu há 2 dias.' }),
  },
  acesso_pausado: {
    categoria: 'UTILITY',
    texto: '{{1}}, sua assinatura venceu há 3 dias e você voltou ao plano Gratuito. Seus anúncios e contatos continuam guardados. É só pagar para voltar ao Básico na hora.',
    botao: 'Pagar e voltar ao Básico → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome), botaoLink(v.link)],
    email: (v) => ({ assunto: 'Você voltou ao plano Gratuito', texto: `${v.nome}, para voltar ao Básico é só pagar: ${v.url}` }),
    push: () => ({ titulo: 'Você voltou ao plano Gratuito', corpo: 'Toque para assinar e voltar ao Básico na hora.' }),
  },
  recibo_pix: {
    categoria: 'UTILITY', essencial: true,
    texto: 'Pagamento recebido! Pix de R$ {{1}} em {{2}}.\nSua assinatura AGROVINC está ativa até {{3}}. O próximo Pix chega aqui nesse dia.',
    botao: '(opcional) Ver recibo → {URL_SITE}/recibo/{{1}}',
    whatsapp: (v) => [corpo(v.valor, v.data, v.ate)],
    email: (v) => ({ assunto: 'Pagamento recebido', texto: `Pix de R$ ${v.valor} em ${v.data}. Assinatura ativa até ${v.ate}.` }),
  },
  recibo_cartao: {
    categoria: 'UTILITY', essencial: true,
    texto: 'Cobrança aprovada no cartão final {{1}}: R$ {{2}}.\nSua assinatura está ativa até {{3}}.',
    botao: '(opcional) Ver recibo → {URL_SITE}/recibo/{{1}}',
    whatsapp: (v) => [corpo(v.final, v.valor, v.ate)],
    email: (v) => ({ assunto: 'Cobrança aprovada', texto: `Cartão final ${v.final}: R$ ${v.valor}. Assinatura ativa até ${v.ate}.` }),
  },
  cartao_recusado: {
    categoria: 'UTILITY', essencial: true,
    texto: '{{1}}, não conseguimos cobrar a assinatura no cartão final {{2}} (pode ser falta de limite ou cartão vencido).\nPague com Pix ou troque o cartão para não voltar ao plano Gratuito.',
    botao: 'Pagar ou trocar cartão → {URL_SITE}/ativar/{{1}}',
    whatsapp: (v) => [corpo(v.nome, v.final), botaoLink(v.link)],
    email: (v) => ({ assunto: 'Não conseguimos cobrar no seu cartão', texto: `${v.nome}, pague com Pix ou troque o cartão: ${v.url}` }),
  },
};

MODELOS.novo_orcamento = {
  categoria: 'UTILITY', essencial: true,
  texto: 'Olá, {{1}}! {{4}} pediu um orçamento para o seu anúncio "{{2}}", {{3}}.\nAbra o app AGROVINC em Pedidos para ver e responder.',
  botao: 'Abrir o app → link fixo: {URL_SITE}/app',
  whatsapp: (v) => [corpo(v.nome, v.titulo, v.quando, v.contratante)],
  email: (v) => ({ assunto: `Novo pedido de orçamento: ${v.titulo}`, texto: `${v.nome}, ${v.contratante} pediu um orçamento para "${v.titulo}", ${v.quando}. Abra o app AGROVINC em Pedidos.` }),
  push: (v) => ({ titulo: 'Novo pedido de orçamento', corpo: `${v.contratante} quer contratar "${v.titulo}", ${v.quando}.` }),
};

export const TIPOS = Object.keys(MODELOS);
