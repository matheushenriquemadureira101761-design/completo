# Atualização "no ar" (OTA): mudar o app sem passar pela loja

Já está **configurado no código**. Falta só você fazer 2 comandos uma vez (embaixo). Depois disso, mudar o app para todo mundo é **1 comando ou 1 clique**.

## A resposta curta para a sua pergunta

> "O app já está na loja. Eu mudo o código no GitHub. Atualiza na hora? Demora?"

1. **O GitHub sozinho não muda o app do celular.** Ele só guarda o código.
2. Para o app mudar, você **"publica a atualização"**. Dois jeitos:
   - 1 comando no computador, **ou**
   - 1 clique no GitHub (aba **Actions** → "Atualizar o app no ar" → **Run workflow**). Já deixei esse botão pronto.
3. **Publicar leva uns 2 a 5 minutos.**
4. **Cada pessoa recebe quando abrir o app**, estando com internet. O app confere ao abrir; se tiver novidade, ele baixa (espera no máximo 5 segundos) e **reinicia sozinho já na versão nova**. Se a internet estiver ruim, abre normal e pega a novidade da próxima vez.
5. Quem **não abre o app** não recebe até abrir. Em geral, em 1 ou 2 dias quase todo mundo que usa já está na versão nova.
6. **Não precisa a pessoa fazer nada**, nem ir na loja.

## O que vai no ar e o que NÃO vai

| Mudança | Vai no ar? |
|---|---|
| Texto, nome de botão (ex.: "fornecedor" → "quem oferece") | ✅ Sim |
| Cor, visual, tamanho de letra, ícones dentro das telas | ✅ Sim |
| Tela nova feita só com o que o app já tem | ✅ Sim |
| Regra do app (conta, filtro, o que aparece quando) | ✅ Sim |
| Corrigir erro no código do app | ✅ Sim |
| Termos de Uso e Política **dentro do app** | ✅ Sim (e também rode `npm run legal` no servidor) |
| Mudança **no servidor** (regras, banco, planos) | ✅ Vale **na hora para todos**, nem precisa de atualização do app |
| Colocar uma **biblioteca nova que usa o celular** (ex.: leitor de código de barras, Bluetooth) | ❌ Precisa de versão nova na loja |
| **Permissão nova** (ex.: contatos, calendário) | ❌ Loja |
| **Ícone do app, nome do app, tela de abertura nativa** | ❌ Loja |
| Mudar versão do Expo | ❌ Loja |

Se você tentar mandar uma atualização que **precisa de loja**, o sistema **não entrega para os aplicativos antigos** (cada app tem uma "impressão digital" do que tem por dentro; só recebe atualização quem for compatível). Ou seja, **não estraga o app de quem já instalou**.

## Fazer uma vez (preciso que você faça no seu computador)

Na pasta `app`:
```
npm install -g eas-cli
eas login
eas init
eas update:configure
```
Pronto: o `app.json` fica com o endereço certo das atualizações.
Depois, o primeiro app para a loja é gerado com `eas build --platform all --profile production` (veja `RELATORIO-LOJAS.md`).
**Importante:** o app que vai para a loja **já precisa ter essa configuração**, senão ele não sabe receber atualização depois.

Também, uma vez, no site **expo.dev** → seu projeto → **Environment variables** → ambiente **production**, cadastre `EXPO_PUBLIC_API_URL` (endereço do servidor), `EXPO_PUBLIC_WHATSAPP_SUPORTE` e `EXPO_PUBLIC_EMAIL_SUPORTE`. (As atualizações no ar usam essas variáveis; se ficarem de fora, o app novo pode apontar para o lugar errado.)

## Todo dia: publicar uma mudança

**Jeito 1 — comando (na pasta `app`):**
```
eas update --channel production --environment production --message "Troca de textos da tela inicial"
```
**Jeito 2 — GitHub:** aba **Actions** → **Atualizar o app no ar** → **Run workflow** → escreva o que mudou → **Run**.
(Antes de usar, crie o segredo `EXPO_TOKEN` no GitHub: Settings → Secrets and variables → Actions. O token se cria em expo.dev → Account settings → Access tokens.)
Esse botão **roda os testes do app antes**: se falhar, não publica nada.

## Cuidados (leia uma vez)

1. **Teste antes** no canal de testadores: use `--channel preview --environment preview`. Quem tem a versão de teste (`eas build --profile preview`) vê primeiro. Se estiver bom, publique no `production`.
2. **Se der errado**: abra expo.dev → seu projeto → **Updates**, ache a atualização anterior que estava boa e use **"Republish"**, ou rode `eas update:republish`. (Confira `eas update --help` para as opções da versão atual do programa.) As pessoas voltam para a versão boa **na próxima abertura**.
3. **Nunca mande no ar algo que mude o propósito do app.** Apple e Google aceitam correções e ajustes. Se virar **outro tipo de app**, eles consideram burla da revisão. Mudança grande: passe pela loja.
4. **O servidor precisa aguentar o app velho.** Como nem todos atualizam no mesmo dia, o servidor deve continuar entendendo a versão antiga por um tempo. Regra simples: **suba o servidor primeiro**, depois o app; e **não tire** uma resposta que o app velho usa.
5. **Custo**: o Expo tem plano gratuito com um limite de pessoas atualizando por mês. Passando disso, cobra. Confira os valores atuais em expo.dev/pricing.
6. **Onde funciona**: só no **app instalado pela loja** (ou na versão de teste gerada pelo `eas build`). No `Expo Go` e no computador, **não** (de propósito).
7. **Primeira vez que o app abre**: a primeira abertura depois da instalação usa a versão que veio na loja; a atualização entra na abertura seguinte (ou na mesma, se a internet for rápida).

## Como funciona por dentro (para quem for mexer)

- `app/app.json`: `runtimeVersion` com política `fingerprint` e `updates` (confere ao abrir).
- `app/eas.json`: cada tipo de build tem o seu **canal** (`development`, `preview`, `production`).
- `app/src/servicos/atualizacao.js`: o código que confere, baixa e reinicia (espera no máximo 5 segundos para não segurar a abertura).
- `app/src/app/index.js`: chama isso logo na abertura, antes de entrar na conta.
- `.github/workflows/atualizar-no-ar.yml`: o botão do GitHub.
