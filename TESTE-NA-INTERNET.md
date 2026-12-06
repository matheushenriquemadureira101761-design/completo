# Testar o AGROVINC na internet (antes das lojas)

Resultado: um endereço do servidor + painel da equipe, e uma versão web do app para você e seus amigos testarem no navegador ou no celular.

## Parte 1: servidor + banco + painel (Render, grátis)
1. Entre em render.com e crie a conta com o seu GitHub.
2. **New → Blueprint** → escolha o repositório `completo`. Ele lê o arquivo `render.yaml` e cria o servidor e o banco sozinho. Clique em **Apply**.
3. Espere uns 5 a 10 minutos. Quando ficar "Live", abra o endereço (algo como `https://agrovinc-servidor.onrender.com`).
   - `/pronto` deve mostrar que está ok.
4. **Painel da equipe:** `SEU-ENDEREÇO/painel`. A chave está em Render → agrovinc-servidor → **Environment** → `ADMIN_TOKEN` (clique no olho para ver).
5. O banco nasce **vazio**. O Guia, os anúncios etc. você cadastra.

Cuidados do plano grátis:
- O servidor "dorme" depois de uns 15 minutos sem uso. O primeiro acesso demora ~1 minuto para acordar.
- O banco grátis do Render **expira em 30 dias**. Serve para teste, não para guardar dados de verdade.
- `MODO_TESTE=true`: o código de entrada aparece na tela (não manda WhatsApp/SMS) e as compras são simuladas. Por isso **nunca** use esse modo com clientes reais.

## Parte 2: versão web do app
Na pasta `app`, no seu computador:
```powershell
$env:EXPO_PUBLIC_API_URL = "https://SEU-ENDEREÇO.onrender.com"
npx expo export --platform web
```
A pasta `dist` que nasce é o site. Suba no **Netlify** (netlify.com → Add new site → Deploy manually → arraste a pasta `dist`). O arquivo `_redirects` já está dentro para as rotas funcionarem.

## O que testar e o que não dá
- Dá: telas, buscas, anúncios, conversa, orçamentos, negócios, Guia, painel, regras de plano, cores.
- Não dá no web: compra do plano pela loja, GPS em segundo plano, avisos no celular, textos editados pelo painel. Esses ficam para o celular (teste interno da Google Play / TestFlight).

## Alternativa: Railway (servidor e banco no mesmo painel)
1. Entre em railway.com com o seu GitHub → **New Project → Deploy from GitHub repo** → `completo`. Ele lê o `railway.json` e usa o Dockerfile.
2. No mesmo projeto: **+ New → Database → PostgreSQL**.
3. No serviço do servidor → **Variables**, crie:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (liga ao banco)
   - `PORTA` = `3333`
   - `MODO_TESTE` = `true`
   - `SEGREDO_SERVIDOR` = uma frase longa qualquer
   - `ADMIN_TOKEN` = uma frase longa (mín. 20 letras): é a chave do painel
4. Em **Settings → Networking → Generate Domain** (porta 3333). Esse é o endereço. O painel fica em `/painel`.
