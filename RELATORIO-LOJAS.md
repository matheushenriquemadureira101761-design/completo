# O que falta para subir o AGROVINC nas lojas (e como fazer)

Escrito em 02/12/2026, depois de revisar **todo** o código (servidor, aplicativo e painel).
Linguagem simples de propósito. Onde está "✅" já está pronto no código. Onde está "⬜" falta fazer.
"**Você**" = o dono. "**Eu**" = o Claude (posso fazer quando você me pedir).

> **Resumo em 5 linhas**
> 1. O código do app está pronto para as lojas. Não sobrou nenhum dado inventado.
> 2. O que falta é, na maior parte, **coisa de fora do código**: contas das lojas, servidor, domínio, textos legais com os seus dados e as chaves (WhatsApp, Google, Apple).
> 3. Tem **7 decisões suas** que mudam o app (parte 2 deste relatório). A mais importante é a do plano Gratuito.
> 4. **Nada foi testado em celular de verdade ainda** (GPS andando, notificação, compra pela loja, mapa). Isso é obrigatório antes de enviar.
> 5. Depois que o app estiver na loja, as mudanças de tela e de texto podem ir **"no ar"** sem passar pela loja (veja `ATUALIZACAO-NO-AR.md`).

---

## PARTE 1 — O que fazer, na ordem

### Passo 1. Decidir as 7 coisas da Parte 2
Sem isso eu não consigo fechar o app. Leva 15 minutos para decidir. Está tudo explicado lá embaixo.

### Passo 2. Preencher seus dados nos textos legais ⬜ (Você)
As lojas **recusam** o app se a política de privacidade tiver buraco.
No arquivo `app/src/conteudo/termos.js` ainda tem 3 trechos escritos assim: `[inserir ...]`:
- **Razão social e CNPJ** (se ainda não tem CNPJ, a loja aceita pessoa física, mas o texto precisa ter o seu nome).
- **Encarregado de dados (DPO)**: pode ser você mesmo. Precisa de nome e e-mail.
- **E-mail ou telefone de contato** para dúvidas de privacidade.

Como fazer: me mande esses dados e eu preencho. Depois eu rodo `npm run legal` (pasta `backend`) para o servidor mostrar o mesmo texto no site.
✅ Já criei as páginas públicas que as lojas pedem. Quando o servidor estiver no ar, elas abrem em:
- `https://api.agrovinc.com.br/termos`
- `https://api.agrovinc.com.br/privacidade`
- `https://api.agrovinc.com.br/suporte`
- `https://api.agrovinc.com.br/excluir-conta`

Você vai copiar esses endereços nos formulários das lojas. No servidor, configure `SUPORTE_EMAIL` e `SUPORTE_WHATSAPP` (aparecem na página de suporte).

> Atenção: o texto dos Termos é o "documento oficial 1.3". Eu **acrescentei** nele o que o app realmente faz (chat, foto, voz, GPS durante o transporte, documento de identidade, denúncia de pessoa). **Mande um advogado ler antes de publicar.** Eu não substituo advogado.

### Passo 3. Montar o servidor de verdade ⬜ (Você + eu ajudo)
O app só funciona se o servidor estiver no ar com endereço seguro (https). O servidor **se recusa a ligar em produção** se faltar alguma coisa importante (é proposital, para você não esquecer).
O que precisa:
1. **Um provedor** para rodar o servidor (Render, Railway, Fly.io, ou uma máquina na AWS/Google). Dá para rodar com o `Dockerfile` que já existe.
2. **Banco PostgreSQL gerenciado**, com **backup automático diário** (peça isso na hora de contratar e teste restaurar uma vez).
3. **Domínio**: `api.agrovinc.com.br` apontando para o servidor, com certificado https (a maioria dos provedores faz sozinho).
4. **Lugar para as fotos** (S3 da Amazon ou R2 da Cloudflare). Sem isso, as fotos ficam no disco do servidor e **somem** a cada atualização. Variável `FOTOS_S3_BUCKET`.
5. **Serviço de rotas próprio** (o mapa do caminho do caminhão). O endereço público de teste não pode ser usado em produção. Variável `ROTAS_URL`.
6. **Variáveis do servidor** (modelo em `backend/.env.example`). As obrigatórias em produção: `SEGREDO_SERVIDOR` (frase longa aleatória), `ADMIN_TOKEN` (20+ letras, é a senha do painel da equipe), `DATABASE_URL`, `WHATSAPP_TOKEN`, `FOTOS_S3_BUCKET`, `ROTAS_URL`. E **`MODO_TESTE=false`** (se ficar `true`, o código de acesso aparece na tela e qualquer um entra).
7. **Zerar tudo**: suba com **banco vazio**. As tabelas se criam sozinhas na primeira vez (migrações 001 a 021). Não existe nenhum arquivo de dados de exemplo no projeto. Depois você cadastra as pessoas reais.

### Passo 4. Envio de código por WhatsApp, SMS e e-mail ⬜ (Você)
Sem isso **ninguém consegue criar conta** (o código de acesso é enviado por aí).
- **WhatsApp Business (Meta)**: criar conta no Meta Business, verificar a empresa, cadastrar o número, criar os **modelos de mensagem** (código de acesso, lembrete de vencimento, aviso de teste acabando) e esperar a Meta aprovar. Pode levar dias. Variáveis `WHATSAPP_*`.
- **SMS** (Zenvia ou Twilio): é o plano B quando a pessoa não tem WhatsApp. Variáveis `SMS_PROVEDOR` e as do provedor.
- **E-mail** (SMTP): para quem prefere código por e-mail e para avisos da equipe. Variáveis `SMTP_*`.
Dica: comece só com WhatsApp + e-mail. SMS depois.

### Passo 5. Contas nas lojas ⬜ (Você)
| Loja | Custo | O que precisa |
|---|---|---|
| **Google Play** | US$ 25 uma vez | Conta de desenvolvedor. Verificação de identidade (documento). **Conta pessoal nova** costuma exigir um **teste fechado com várias pessoas durante ~14 dias** antes de liberar para todos (confira o número atual na Play Console). Conta de **empresa (CNPJ)** costuma escapar disso. |
| **Apple** | US$ 99 por ano | Apple Developer Program. Para empresa, precisa do número D-U-N-S (grátis, mas demora). |

Faça as duas contas **hoje**: as verificações demoram dias e não dependem de mim.

### Passo 6. Ligar o app ao Expo (EAS) ⬜ (Você roda, eu guio)
O EAS é quem gera o app para as lojas e leva as atualizações "no ar". No computador, na pasta `app`:
```
npm install -g eas-cli
eas login
eas init
eas update:configure
```
- `eas init` cria o código do projeto (projectId) e grava no `app.json`.
- `eas update:configure` grava o endereço das atualizações no ar.
Depois, no site do Expo (expo.dev), em **Environment variables → production**, cadastre:
- `EXPO_PUBLIC_API_URL` = `https://api.agrovinc.com.br`
- `EXPO_PUBLIC_WHATSAPP_SUPORTE` = número de suporte, só números, com 55 e DDD (ex.: 5566999999999)
- `EXPO_PUBLIC_EMAIL_SUPORTE` = e-mail de suporte
- ⚠️ **NÃO cadastre** `EXPO_PUBLIC_LOJA_SIMULADA` (ela simula compras).
- `GOOGLE_MAPS_API_KEY` = chave do Google Maps (como segredo).

### Passo 7. Notificações (push) ⬜ (Você)
- **Android**: criar projeto no Firebase (grátis), baixar `google-services.json`, e subir a chave com `eas credentials`. Sem isso, o Android **não recebe aviso** (carga nova, proposta, rota).
- **iPhone**: o próprio `eas build` cria a chave de push da Apple se você deixar.
- Teste em celular de verdade (no simulador/emulador não funciona push).

### Passo 8. Mapa ⬜ (Você)
- Criar chave do **Google Maps** (Maps SDK for Android) no Google Cloud, **restringir** ao pacote `br.com.agrovinc.app`. No iPhone o app usa o mapa da Apple (sem chave).

### Passo 9. Assinatura pela loja ⬜ (Você + eu)
O app vende **uma assinatura**: `agrovinc_assinatura_mensal`, **R$ 44,90 por mês** (Plano Básico).
1. **Google Play Console** → Monetizar → Assinaturas → criar com esse código exato e esse preço.
2. **App Store Connect** → o app → Assinaturas → criar grupo e produto com esse código e preço.
3. **Servidor confere a compra direto com a loja** (é mais seguro): Google pede uma **conta de serviço** (arquivo JSON) → variáveis `GOOGLE_*`. A Apple pede uma **chave .p8** + Issuer ID + Key ID → variáveis `APPLE_*`.
4. **Avisos automáticos** (cancelamento, renovação, reembolso): configurar as notificações em tempo real do Google (RTDN) e as notificações do servidor da Apple apontando para o endereço do servidor.
5. Testar com **contas de teste** das lojas (sandbox) antes de abrir ao público.
6. **Pró (R$ 119,90)**: criar uma segunda assinatura com o código `agrovinc_pro_mensal`, no mesmo grupo de assinaturas do Básico (Apple).

⚠️ **Regra das lojas:** como a assinatura libera funções dentro do app, **as lojas exigem que a cobrança passe por elas** (a loja fica com uma parte). Veja a decisão D5 abaixo sobre o link de Pix/cartão.

### Passo 10. Conta de teste para quem revisa o app ⬜ (Você)
Quem revisa o app na Apple e no Google **precisa entrar**. Como o login é por código no WhatsApp (que o revisor não recebe):
1. Crie uma conta normal no app com um número seu.
2. Em **Conta → Trocar senha**, cadastre uma senha (a mesma tela serve para criar a primeira).
3. Na hora de enviar para a loja, escreva nas "Notas para o revisor": número + senha + "entrar com senha".
Isso já funciona no código.

### Passo 11. Material para a página da loja ⬜ (Você + eu ajudo)
- **Nome**: AGROVINC (veja decisão D7 sobre o nome).
- **Descrição curta** (80 letras) e **descrição completa** — eu escrevo se você pedir.
- **Ícone** 1024×1024 (já existe em `assets/icone.png`, confira o tamanho).
- **Prints da tela** (mínimo 2, ideal 5–8). Como o app está sem dados, **suba um servidor de teste** (staging) com dados de exemplo só para tirar os prints. **Nunca coloque dado de exemplo no servidor de verdade.**
- **Imagem de destaque** 1024×500 (só Google).
- **Categoria**: Negócios.
- **Classificação de idade**: o app tem chat entre desconhecidos (conteúdo de usuário). Responda o questionário com honestidade. Provavelmente 12+ ou 17+ na Apple por causa do chat.
- **Endereços públicos**: política de privacidade, termos, suporte, exclusão de conta (Passo 2).

### Passo 12. Formulários de privacidade das lojas ⬜ (Você + eu preencho a lista)
Google ("Segurança dos dados") e Apple ("Privacidade do app") pedem a lista do que o app coleta. É a mesma lista da Política de Privacidade:
- Nome, telefone/WhatsApp, e-mail, cidade
- **Localização precisa** (só durante o transporte, com o app aberto, e só se o motorista autorizar)
- Fotos (anúncios, perfil, chat), **gravações de voz** (chat), mensagens
- **Foto de documento** (opcional, para o selo; **apagada** depois da análise)
- Identificador para notificações
- Compras (assinatura)
Todos são "ligados à conta". **Nenhum** é usado para publicidade nem vendido. O app **não tem** rastreamento de anúncios.
Exclusão de conta: **dentro do app** (Conta → Excluir minha conta) **e** pelo endereço `/excluir-conta`.

### Passo 13. Conferir tudo em celular de verdade ⬜ (Você + eu)
Faça uma "build de teste" (`eas build --profile preview`) e passe por essa lista **num Android e, se possível, num iPhone**:
- [ ] Criar conta com código por WhatsApp / SMS / e-mail
- [ ] Entrar com senha; recuperar senha
- [ ] Publicar anúncio com fotos (câmera e galeria)
- [ ] Buscar, favoritar, pedir orçamento, receber proposta, aceitar
- [ ] Chat: texto, foto, voz, **denunciar** e **bloquear** pelo menu "⋯"
- [ ] Iniciar transporte com GPS **andando de carro** + acompanhar pelo outro celular
- [ ] Receber notificação com o app **fechado**
- [ ] Assinar pela loja (conta de teste) e **restaurar compra**
- [ ] Excluir conta
- [ ] Letras grandes ligadas; botão "Ouvir"
- [ ] Sem internet: aviso aparece, mensagem espera na fila
- [ ] Aparelho Android simples/antigo (as pessoas do campo usam esses)

### Passo 14. Enviar ⬜
```
eas build --platform all --profile production
eas submit --platform android
eas submit --platform ios
```
A Apple costuma responder em 1–3 dias; o Google, em horas a poucos dias. **Se recusarem, a mensagem diz o motivo**: me mande que eu corrijo.

---

## PARTE 2 — As 7 decisões (todas respondidas por você em 02/12/2026)

| # | Decisão | O que ficou | No código? |
|---|---|---|---|
| D1 | Plano Gratuito | **Para sempre.** Depois dos 7 dias, ou se a assinatura vencer, a pessoa **volta ao Gratuito** e continua usando o app (nada é pausado). | ✅ Feito e testado |
| D1b | O que vale nos 7 primeiros dias | **Vantagens do Básico** (WhatsApp, GPS, calculadora, sem limite de ofertas). No 8º dia volta ao Gratuito sem perder nada. | ✅ Feito (chave `TESTE_LIBERA_BASICO` em `backend/src/lib/planos.js`) |
| D2 | Foto e voz no chat do Gratuito | **Liberado para todos.** | ✅ Já era assim; agora tem teste |
| D3 | Nome "fornecedor" | **"Quem oferece" e "Quem precisa"** | ✅ Telas, painel, Termos e mensagens do servidor |
| D4 | "Preciso de…" nos 3 pedidos | **Conta**, junto com cargas abertas e pedidos de transporte. | ✅ Já contava (conferi); mensagens e tela de Planos agora dizem isso; tem teste |
| D5 | Como pagar no app | **Só pela loja.** O app nunca mostra Pix. Link de Pix só para quem assina pelo site. | ✅ Termos 4.5 ajustado; avisos do teste não levam mais link |
| D6 | Preços | **Básico R$ 44,90** e **Pró R$ 119,90** (antes o Básico era R$ 29,90). | ✅ Servidor, app, Termos e testes |
| D7 | Nome | **AGROVINC** | ✅ O código só usa AGROVINC. Falta você pesquisar no INPI |

### O que você precisa fazer por causa dessas decisões
1. **Cadastrar o preço R$ 44,90** na assinatura das lojas (Passo 9). Se já tinha criado com R$ 29,90, crie com o preço novo.
2. **Reenviar à Meta (WhatsApp Manager) os modelos de mensagem que mudaram de texto**, porque modelo aprovado não pode mudar: `boas_vindas_teste`, `teste_faltam_2_dias`, `teste_ultimo_dia`, `teste_terminou`, `cobranca_atrasada`, `ultimo_aviso`, `acesso_pausado`, `cartao_recusado`. Os textos novos estão em `backend/src/services/mensagens/modelos.js` (os 3 primeiros do teste ficaram **sem botão de link**).
3. **Termos subiram para a versão 1.4** (Gratuito para sempre, preços, pagamento só pela loja no app). Quem já aceitou a 1.3 não é perguntado de novo (veja "Bom ter" nº 31). Preencha os 3 trechos "[inserir ...]" e mostre a um advogado.
4. **Suba o servidor antes do app.** O servidor novo não manda mais o erro de "acesso pausado" e o app novo não tem mais essa tela.

### Atenção sobre D1b (teste = Básico)
Nos 7 primeiros dias, **dá para trocar telefone e WhatsApp no chat sem pagar**, porque o teste vale como Básico. Se isso virar problema, troque `TESTE_LIBERA_BASICO` para `false` (o teste passa a valer só o Gratuito) ou me peça.

### Pró pela loja (feito no código)
O Pró agora é uma **segunda assinatura dentro do app**, código `agrovinc_pro_mensal`, **R$ 119,90 por mês**. Compra o servidor confere direto com a loja e libera o Pró até o fim do período pago; cancelamento/reembolso tiram o Pró. Você precisa **criar esse produto no Google Play e na App Store** (Passo 9, igual ao Básico) e, se quiser outro código, definir `LOJA_PRODUTO_PRO_ID` no servidor. Não foi testado com as lojas de verdade (só com compra simulada).

---

## PARTE 3 — O que eu já deixei pronto nas lojas (não precisa refazer)

✅ Exclusão de conta dentro do app **e** em página pública (exigência do Google e da Apple).
✅ Denunciar anúncio, **denunciar pessoa no chat**, **bloquear pessoa** (exigência da Apple para apps com conteúdo de usuários, regra 1.2). A equipe vê e decide no painel, **aba "Denúncias de pessoas"**, com prazo de 24 horas.
✅ Filtro de palavrões e de telefone/e-mail/link nos textos públicos.
✅ Termos e Privacidade dentro do app e em página pública.
✅ "Restaurar compra" e texto de renovação/cancelamento ao lado do botão de assinar (exigências da Apple).
✅ Pedido de permissão com explicação clara (localização, câmera, fotos, microfone).
✅ Sem pagamento dentro do app entre as pessoas (só a assinatura).
✅ Atualização "no ar" (OTA) configurada.
✅ Trava: o modo de demonstração **nunca liga** no app publicado; a compra simulada também não.
✅ Todos os dados de exemplo removidos do código (empresas de exemplo, banner, dica de senha de teste).
✅ Painel da equipe com auditoria de tudo que a equipe faz.
✅ 200 testes do servidor + 14 do app passando; servidor sem falhas de segurança conhecidas nas peças que ele usa (`npm audit` = 0).

## PARTE 4 — Atenção (coisas que podem derrubar na revisão)

1. **Suporte que funciona**: o botão "Falar com o suporte" precisa abrir algo. Configure `EXPO_PUBLIC_WHATSAPP_SUPORTE` e/ou `EXPO_PUBLIC_EMAIL_SUPORTE` (Passo 6). Se esquecer, o botão mostra "canal ainda não configurado": **a loja pode recusar**.
2. **Plano Pró**: contratado pela loja (produto `agrovinc_pro_mensal`). Sem esse produto criado nas lojas, o botão de assinar o Pró não funciona.
3. **Pix por link**: decidido (D5): o app só vende pela loja. A página de pagamento (`/ativar`) e as mensagens de cobrança por WhatsApp continuam para quem assina pelo site; **não ponha botão no app que leve a essa página**.
4. **Preço**: o botão "Assinar por R$ 44,90" vem do servidor (`VALOR_CENTAVOS`). A loja pode mostrar outro valor (impostos/região); o que vale é o preço cadastrado na loja, que deve ser **R$ 44,90**. Eu ajusto o botão para mostrar o preço que a loja devolver quando as lojas estiverem configuradas.
5. **Reembolso de 7 dias**: os Termos falam em devolução de 7 dias (Código do Consumidor). Para compra feita **pela loja**, **quem devolve é a loja** (Apple/Google). Combine com seu contador/advogado como responder quem pedir.
6. **Nota fiscal**: assinatura gera receita; fale com um contador para emitir nota (e saber a forma de repasse que as lojas fazem).
7. **Excluir conta apaga tudo**, inclusive o histórico de pagamentos da pessoa. Se o contador disser que precisa guardar algum registro por X anos, **me avise antes de lançar**.
8. **Chave do painel**: o painel da equipe usa **uma única chave** (`ADMIN_TOKEN`) para todos. Se mais de uma pessoa da equipe entrar, não dá para saber quem fez o quê. Para equipe maior, o ideal é cada pessoa ter o seu login (está no relatório "Bom ter").
9. **Primeira semana**: alguém precisa olhar o painel **todo dia** (denúncias em 24 h, verificações de documento, mensagens barradas). A promessa de 24 horas está escrita no app e nos Termos.
10. **Dependências do app**: o `npm audit` do app lista 16 avisos, **todos em ferramentas de construção do Expo** (não rodam dentro do celular). Resolvem quando o Expo lançar a próxima versão. Não bloqueia a loja.

## PARTE 5 — O que NÃO vai bloquear mas você deve saber

- Para mudar **ícone, nome, permissões ou trocar uma biblioteca com parte nativa**, tem que gerar um **app novo** e passar pela loja. Textos, telas, cores e regras **vão no ar** (veja `ATUALIZACAO-NO-AR.md`).
- O servidor **migra o banco sozinho** ao ligar. Mudou o banco? Lembre de subir o servidor **antes** de liberar app que usa a mudança.
- App em Android **antigo** pode ser lento nas telas de mapa. Por isso o teste no Passo 13.
