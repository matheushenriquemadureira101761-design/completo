# Painel da equipe: o que você controla sozinho

O painel é um site (fica no servidor, em `/painel`). Você entra com a **chave da equipe**. Tudo o que você muda aqui vale no app **na próxima vez que a pessoa abrir**, sem passar pelas lojas.

| Aba | O que muda |
|---|---|
| **Aparência do app** | 5 paletas de cor, 4 letras, 3 modelos da tela inicial, cor por cor, com prévia. |
| **Textos do app** | Qualquer frase do app (busca a frase, escreve a nova, salva). |
| **Planos e regras** | Dias de teste grátis, se o teste vale o Básico, limites do Gratuito (ofertas e pedidos), foto/voz no Gratuito, promoção "Básico para todos até…", pausar cadastros novos. |
| **Usuários** | Dar Plano Básico ou Pró de cortesia até uma data para uma pessoa. Suspender/reativar. |
| **Guia da região** | Cadastrar empresas reais (oficina, drone, avião, guincho, revenda…) e ver pedidos de "é minha / corrigir / remover". |

## O que NÃO muda por aqui
- **Preço do Básico e do Pró**: é o das lojas (Google Play e App Store). O valor mostrado no app vem do servidor (`VALOR_CENTAVOS` e `VALOR_PRO_CENTAVOS`) e tem de bater com a loja.
- **Letras novas e modelos de tela novos**: só os que já estão dentro do app. Para ter outro, é preciso uma atualização (ou nova versão nas lojas, se mexer em algo nativo).
- **Termos de Uso**: têm versão e aceite; mudam no código.

## Cuidados
- **Textos:** a frase tem de ser igual à original, letra por letra. Frases com nome, número ou data no meio ("Olá, João", "Teste do Básico · 5 dias") não dá para trocar. Se o app ganhar frases novas, rode `npm run textos` na pasta `backend` para atualizar a lista de busca.
- **Cores:** cuidado com o contraste (texto claro em fundo claro). Se errar, "Voltar ao original".
- **Cadastros novos pausados:** só barra pessoas novas; quem já tem conta continua entrando.
- **Mensagens do WhatsApp e os Termos** ainda falam "7 dias". Se mudar os dias de teste, as mensagens aprovadas pela Meta e os Termos continuam com o texto antigo.

## Guia da região: regras de ouro
- Só **empresa** (não pessoa física) e só **telefone comercial público**. O formulário pede essa confirmação.
- O app **não contata** nenhuma empresa: nada de convite, mensagem ou aviso automático. Se você quiser convidar alguém, faça por fora, de pessoa para pessoa.
- Sem nota, sem avaliação, sem dizer que é "parceira". Cada cadastro aparece como "Encontrada na região · dados públicos".
- A empresa pode pedir, pelo app, para reivindicar, corrigir ou remover. Você decide no painel.
- O guia **começa vazio**: o código não traz nenhuma empresa de exemplo. Você cadastra as reais.

## Como colocar no ar
1. Publique o servidor novo (ele roda as migrações 022, 023 e 024 sozinho).
2. Gere o app novo (a primeira versão com esta função precisa passar pela revisão das lojas, uma vez).
3. Depois disso, tudo acima é mudado pelo painel.
