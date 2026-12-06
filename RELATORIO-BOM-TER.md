# O que é "bom ter" (não bloqueia a loja, mas melhora muito)

Escrito em 02/12/2026, depois de revisar todo o código.
Aqui está o que **não** impede de lançar, mas que uma empresa séria teria. Está em ordem do que mais vale a pena.
**Esforço:** 🟢 pequeno (horas) · 🟡 médio (1–3 dias) · 🔴 grande (semanas).
**Quando:** "antes" = eu recomendo fazer antes de abrir ao público · "1º mês" = no primeiro mês · "depois" = quando tiver gente usando.

---

## 1. Para o app não cair e para você saber quando cair

| # | O que | Por quê, em português simples | Esforço | Quando |
|---|---|---|---|---|
| 1 | **Aviso de erro automático** (Sentry ou parecido) no servidor e no app | Hoje, se o app travar no celular de alguém, **você não fica sabendo**. Com isso, chega um aviso com o motivo. | 🟢 | antes |
| 2 | **Monitor de servidor no ar** (UptimeRobot, grátis) olhando `/pronto` | Avisa no seu WhatsApp/e-mail se o servidor caiu. O endereço já existe. | 🟢 | antes |
| 3 | **Teste de restaurar o backup** do banco | Backup que nunca foi restaurado não é backup. Faça uma vez e anote o passo a passo. | 🟢 | antes |
| 4 | **Ambiente de teste (staging)** separado do de verdade | Para testar mudanças e tirar prints para a loja **sem** encostar nos dados reais. | 🟡 | antes |
| 5 | **Limite de uso geral da API** | Hoje só o login tem limite por IP. Um robô poderia martelar outras partes. | 🟢 | 1º mês |
| 6 | **Logs organizados** (nível, data, quem) e guardados por 30 dias | Para descobrir o que aconteceu num problema de ontem. | 🟡 | 1º mês |
| 7 | **Trocar pagamento de teste por ambiente real do Asaas** com webhook testado | O código está testado com "servidor falso"; falta testar com a conta de verdade. | 🟢 | antes (se usar Pix) |

## 2. Qualidade do código

| # | O que | Por quê | Esforço | Quando |
|---|---|---|---|---|
| 8 | **Verificador automático de código** (ESLint) no app e no servidor | Pega erro bobo (nome errado, import sobrando) antes de chegar no celular. Hoje só tem os testes. Achei 14 imports sobrando no app, nada grave, mas mostra que falta isso. | 🟢 | 1º mês |
| 9 | **Passar o app para TypeScript** aos poucos | Evita uma classe inteira de erros. Mais trabalho, ganho a longo prazo. | 🔴 | depois |
| 10 | **Teste de tela automático** (Maestro) para o caminho principal: criar conta → anunciar → pedir orçamento | Hoje os testes cobrem o servidor e as contas; **as telas só foram vistas por mim no navegador**. | 🟡 | 1º mês |
| 11 | **Testes do servidor sem espera fixa** | Achei um teste que falhava às vezes por esperar tempo fixo (já corrigi o do WhatsApp). Pode haver outros. | 🟢 | 1º mês |
| 12 | **Atualizar o Expo** quando sair a próxima versão | Resolve os avisos de segurança das ferramentas de construção. | 🟡 | 1º mês |

## 3. Painel da equipe

| # | O que | Por quê | Esforço | Quando |
|---|---|---|---|---|
| 13 | **Login individual para cada pessoa da equipe** (e senha de 2 etapas) | Hoje é **uma chave só**. Se 2 pessoas usam, não dá para saber quem suspendeu uma conta. A Apple e o Google podem perguntar quem modera. | 🟡 | antes (se mais de 1 pessoa) |
| 14 | **Alerta quando chega denúncia** (e-mail/WhatsApp para a equipe) | A promessa é analisar em 24 horas. Hoje só vê quem abre o painel. (Para denúncia de anúncio já existe e-mail se você configurar `EMAIL_MODERACAO`; para pessoa também.) | 🟢 | antes |
| 15 | **Responder ao denunciante** ("analisamos e removemos") | Aumenta a confiança. | 🟢 | 1º mês |
| 16 | **Ver o motivo de cada bloqueio de mensagem** e ajustar o filtro com o tempo | A aba "Chat barrado" já existe. Falta um relatório dos falsos positivos. | 🟢 | depois |
| 17 | **Contestação de negócio** (um dos lados diz que não foi entregue) | Hoje a equipe não tem botão para isso. Como o dinheiro **não passa pelo app**, é mais mediação do que pagamento. | 🟡 | depois |
| 18 | **Painel de números** (quantas contas por semana, quantos anúncios por cidade, quem assina) | Para decidir onde investir. A "Visão geral" tem o básico. | 🟡 | 1º mês |

## 4. Telas e uso do dia a dia

| # | O que | Por quê | Esforço | Quando |
|---|---|---|---|---|
| 19 | **Tela de preferências de aviso** (desligar um tipo de notificação) | Quem cansa de aviso apaga o app. Hoje só dá para desligar tudo no celular. | 🟢 | 1º mês |
| 20 | **Miniaturas das fotos** nas listas | A lista de anúncios baixa a foto grande de cada item; no 4G ruim fica lento e gasta dados. | 🟡 | 1º mês |
| 21 | **Fotos na fila quando está sem internet** | Texto do chat já espera a internet voltar; foto e voz não. | 🟡 | depois |
| 22 | **Compartilhar anúncio** (botão para mandar no WhatsApp com link) | Cada compartilhamento é propaganda grátis. Precisa de link do tipo `agrovinc.com.br/anuncio/123` que abre o app (links universais). | 🟡 | 1º mês |
| 23 | **Paginação** (carregar mais ao rolar) nas listas | O servidor entrega no máximo 100–200 itens por lista. Para cidade pequena não faz diferença; para escala sim. | 🟡 | depois |
| 24 | **Apagar mensagem** e **denunciar uma mensagem específica** | Hoje denuncia a pessoa (e a equipe lê as últimas 15 mensagens). | 🟡 | depois |
| 25 | **Moderar fotos automaticamente** (nudez/violência) | Anúncio e chat aceitam foto. Hoje só a denúncia protege. Serviços como o da Google/AWS fazem isso por centavos. | 🟡 | 1º mês |
| 26 | **Alinhar a página de pagamento** (`ativar.html`) ao visual atual | Ela ainda usa o visual antigo (verde/amarelo). Quem paga por link vê um "outro app". | 🟢 | antes (se usar link) |
| 27 | **Telas para tablet** | O app está só para celular (`supportsTablet: false`). Se um tablet de iPad abrir, aparece pequeno. | 🟡 | depois |
| 28 | **Tradução/ajuste de textos de erro do servidor** | Todas as mensagens já estão em português. Faltam textos para casos raros (ex.: "limite do plano" mais explicativo). | 🟢 | 1º mês |
| 29 | **Testar com leitor de tela** (TalkBack/VoiceOver) | Os botões têm rótulo, mas ninguém testou ouvindo. | 🟢 | 1º mês |

## 5. Regras e jurídico

| # | O que | Por quê | Esforço | Quando |
|---|---|---|---|---|
| 30 | **Prazo de guarda de dados** (ex.: apagar pontos de GPS depois de 90 dias) | A LGPD pede guardar só o necessário. Hoje só as notificações antigas são limpas sozinhas (rotina diária em `jobs/rotinas.js`). Os pontos de GPS são limitados a 300 por transporte, mas **não têm prazo de validade**. Falta decidir os prazos de cada tipo de dado (ex.: GPS 90 dias) e escrever na Política. | 🟢 | antes |
| 31 | **Registro do aceite** a cada versão dos Termos | Hoje guarda a versão e a data que a pessoa aceitou ao criar a conta. Se mudar os Termos, falta pedir um novo aceite. | 🟡 | 1º mês |
| 32 | **Revisão de advogado** nos Termos e na Política | Eu escrevi o que o app faz; advogado confere a forma. | — | antes |
| 33 | **Nota fiscal automática** das assinaturas | O Asaas faz; as lojas repassam o líquido. Conversar com contador. | 🟡 | 1º mês |

## 6. Coisas pequenas que achei e **não** mexi (você decide)

- **"Seguro de carga"** aparece como uma etiqueta sugerida para anúncios de frete. Quem anuncia diz que tem. O app não vende seguro, mas pode parecer que garante. Sugiro trocar por "Tem seguro próprio" ou tirar.
- **Aviso na tela de assinatura**: "Você tem suporte pelo WhatsApp sempre que precisar" — só vale se alguém responder de verdade. Defina o horário.
- **`Alert` no navegador**: em alguns botões de confirmação (cancelar pedido, remover veículo), a versão **web** do app não mostra a pergunta. No celular funciona normal. Só importa se um dia houver versão web.
- **Números digitados com erro** (peso da carga, quantidade em "Preciso de…") viram "vazio" sem avisar. Valor em dinheiro já está corrigido (ponto e vírgula).
- **Imports sobrando** em 14 arquivos do app (limpeza).
