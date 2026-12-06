# Relatório de lógica — AGROVINC (1º/12/2026)

Feito depois de uma revisão de todos os módulos (busca, veículos, perfil/planos, limites, pedidos/propostas, operação, chat, GPS, avaliações, Na Estrada/Retorno, frota, painel). Cada item corrigido tem teste. Os itens "para decidir" não foram mexidos de propósito: dependem de decisão sua.

## 1. Corrigido nesta revisão

| # | Problema | Efeito antes | Correção |
|---|----------|--------------|----------|
| 1 | Seletor de data mostrava só 3 a 14 dias | Quem sai dia 22 não conseguia escolher | Calendário completo (mês a mês) em Na Estrada, cargas, pedido e agenda do veículo; prazos máximos respeitados (30 dias para rota, 60 para período) |
| 2 | Duas pessoas pediam o mesmo veículo no mesmo dia e as duas podiam fechar | Reserva em dobro | O aceite reconfere a agenda do veículo (também no caminho antigo, em que o fornecedor fecha direto) |
| 3 | Cancelar um negócio não desfazia o fechamento | O pedido continuava "Fechado"; a carga aberta ficava "atendida" para sempre | Cancelar marca o pedido como cancelado, devolve as datas ao veículo e reabre a carga (se a data ainda vale) |
| 4 | Dava para aceitar oferta de uma carga com data vencida | Negócio no passado | Aceite barrado com "carga_expirada" |
| 5 | Rota podia ser publicada em dia em que o veículo já estava ocupado | Rota sem nenhuma carga possível | Barrada na publicação |
| 6 | Plano Pró liberado pela equipe ficava bloqueado se o teste grátis tivesse acabado | Pró sem acesso | Pró nunca é pausado por falta de teste/assinatura |
| 7 | A disponibilidade escolhida no formulário de anúncio nunca chegava ao servidor | Campo decorativo | O formulário envia "disponível a partir de" (primeiro dia marcado) |
| 8 | Texto escuro sobre botão verde (restos do tema escuro) em vários pontos | Texto quase invisível | Corrigido; barra inferior do anúncio também |
| 9 | Seta do calendário apontava para o lado errado | Confuso | Corrigido |

## 2. Para decidir (não mexi)

1. **Gratuito de verdade ou só no teste?** Hoje, depois dos 7 dias sem assinar, a conta fica **pausada** e não usa o marketplace (regra que já existia). Então o "Gratuito" (3 ofertas + 3 pedidos) só vale durante o teste. Se o plano Gratuito é permanente, a pausa precisa sair; se não é, os limites do Gratuito perdem sentido. É a decisão mais importante.
2. **Pedido fechado libera a vaga do Gratuito** mesmo com o negócio em andamento. Pelo relatório, a vaga libera "ao concluir, cancelar ou desativar". Quer que "negócio em andamento" continue ocupando vaga?
3. **Carga aberta conta como pedido de transporte ativo** (decisão minha). Na Estrada e Retorno estão liberados a todos os planos.
4. **Entrega nunca confirmada.** Se quem contratou não confirma, o negócio fica "aguardando confirmação" para sempre, a agenda do veículo continua ocupada e a avaliação não libera. Falta definir prazo automático e contestação (o relatório deixou pendente).
5. **Cancelamento só antes de iniciar.** Depois de começar não há como cancelar nem contestar.
6. **Pró:** hoje a equipe libera por data (campo na ficha do usuário no painel). Falta preço, compra e limites. Teto técnico de 50 pessoas por frota, só contra abuso.
7. **Quem avalia na frota:** só o dono, o gestor (que age pela empresa) e quem contratou. Motorista não avalia, não cancela e não confirma.
8. **Aviso por WhatsApp** (modelos aprovados pela Meta) só existe para "novo pedido". Proposta, mensagem e convite chegam por aviso no app (precisa do projeto EAS configurado) e dentro do chat.

## 3. Limitações conhecidas

- **Fuso:** o app usa a data do aparelho; o servidor usa o fuso da cidade do cadastro. Perto da meia-noite pode dar "escolha uma data de hoje em diante" (a mensagem explica).
- **Distâncias** são em linha reta entre o centro das cidades, não por estrada; "desvio" é uma aproximação.
- **GPS** só envia com a tela do transporte aberta (sem rastreamento com o app fechado). Sem mapa embutido: abre no mapa do celular.
- **Chat** atualiza a cada 5 segundos (sem conexão em tempo real). O filtro de contato não é infalível; as barradas ficam na aba "Chat barrado" do painel.
- **Busca:** só filtra veículo ocupado se for enviada uma data; a tela de busca ainda não pede data.
- **Não existem:** fotos de veículo, troca do número de WhatsApp (que é o login) com código, painel com contestação de negócio.
- Código sem uso: `app/src/servicos/filtroContato.js` (o filtro agora é no servidor).
- **Testes:** 138 no servidor (banco real) e 6 no app (regras). Telas não têm teste automático e nada foi testado em celular de verdade.

## 4. Visual

Cabeçalho verde-floresta nas telas internas, tela inicial com destaque, botões e cartões com sombra suave, planos refeitos (Básico em destaque, barras de uso do Gratuito, Pró em dourado discreto). Ainda há telas no estilo antigo (boas-vindas, entrada, termos) e faltam ilustrações e fotos: é a próxima rodada de acabamento.


---

# Rodada 6 (2/12/2026): o que faltava para um app deste porte

## Implementado
| Item | O que faz | Observação |
|------|-----------|------------|
| **Aviso no celular para tudo** | Todo aviso fica numa caixa ("Avisos", com sino e contador na tela inicial) e também vai como push, com o app fechado. Tocar abre a tela certa | Para o push chegar, o projeto precisa estar no EAS (ver "Para publicar") |
| **Retorno avisa quem precisa** | Motorista publica a rota → avisam-se (1) quem tem carga aberta que combina e (2) quem criou um **alerta de cidade** por perto. Carga nova avisa os motoristas com rota compatível | "Passa perto" = a cidade fica a menos de X km do **trecho inteiro**, não só da saída e da chegada. Ex.: Querência → Nova Xavantina avisa quem mora em Água Boa |
| **Mapa real no GPS** | Mapa nativo com o trajeto **por estrada**, caminhão, origem e destino; km restantes e horário de chegada por estrada | Precisa de um serviço de rotas (OSRM) e, no Android, de chave do Google Maps (abaixo). Sem isso, cai para a linha reta |
| **Fotos do veículo** | Até 6 por veículo; aparecem no anúncio, na lista de veículos e no feed de motoristas na estrada | Mesmas regras de imagem dos anúncios |
| **Troca de número de WhatsApp** | Código enviado ao **número novo**; só então troca. Outros aparelhos saem, aviso de segurança | O número antigo fica livre |
| **Favoritos** | Estrela no anúncio; tela "Salvos" | Sai da lista se o anúncio é pausado ou o dono bloqueado |
| **Baixar meus dados (LGPD)** | Arquivo com tudo que é da pessoa; sem senha nem segredos | |
| **Auditoria da equipe** | Toda ação que muda algo no painel é registrada (aba "Auditoria") | O painel usa chave compartilhada: registra o IP, não a pessoa |
| **Produção** | CI (testes no GitHub), Dockerfile, docker-compose, `/pronto`, e o servidor **recusa subir** em produção com configuração insegura | |

## O que eu **não** consigo fazer sozinho (precisa de você)
1. **Chave do Google Maps** (Android): crie em console.cloud.google.com, ative "Maps SDK for Android", e defina `GOOGLE_MAPS_API_KEY` no build (EAS secret). No iPhone o mapa é o da Apple, sem chave.
2. **Serviço de rotas por estrada**: o endereço `router.project-osrm.org` que deixei como padrão é um servidor público de demonstração, **só para testar**. Em produção: hospedar o próprio OSRM (gratuito) ou contratar (Mapbox, Google Directions). Defina `ROTAS_URL`. O servidor recusa subir em produção apontando para o público.
3. **Notificações (push)**: rodar `npx eas-cli init` (cria o projectId em `app.json`), e, no Android, configurar o Firebase (FCM) no EAS. Sem isso o aviso fica só na caixa.
4. **WhatsApp oficial (Meta)**: token e modelos aprovados; sem eles os códigos de acesso não chegam.
5. **Fotos em armazenamento S3/R2** (`FOTOS_S3_*`), senão somem a cada atualização do servidor.
6. **Contas das lojas** (Google Play e Apple) e a política de privacidade publicada.

## Sobre o chat (o que eu quis dizer antes)
O chat **existe** e funciona: conversas guardadas no servidor, vinculadas ao anúncio ou pedido, não lidas, avisos do sistema. O que eu listei como "limitação" era só: (a) as mensagens novas aparecem em até 5 segundos, não no mesmo instante (dá para trocar por conexão em tempo real depois); (b) o filtro que barra telefone/e-mail/link no plano Gratuito não é infalível, por isso as barradas vão para a aba "Chat barrado" do painel.

## Ainda falta (próximas rodadas)
- Envio de foto e áudio no chat; "digitando…" e conexão em tempo real.
- Contestação e prazo automático de entrega (decisão sua; ver itens 4 e 5 acima).
- Busca com alerta salvo para anúncios (hoje o alerta é só de motorista na estrada).
- Pagamento/compra do Plano Pró no app (hoje a equipe libera).
- Verificação de identidade (selo "verificado": CNPJ/CNH/documento do veículo).
- Mapa também na tela do motorista e rota por estrada na busca de fretes.
- Testes nas telas do app (hoje só as regras são testadas) e teste em celular real.

---

## Atualização de 02/12/2026 (decisões do dono)

Estas decisões que estavam pendentes neste relatório **foram respondidas** e já estão no código:
- **O plano Gratuito agora é para sempre.** Depois dos 7 dias de teste (ou se a assinatura vencer), a pessoa **volta ao Gratuito** e continua usando o app. Não existe mais "acesso pausado".
- **Nos 7 primeiros dias** a pessoa usa as vantagens do plano Básico.
- **Preços:** Básico R$ 44,90 por mês e Pró R$ 119,90 por mês.
- **"Preciso de…"** conta nos 3 pedidos ativos do Gratuito. **Foto e voz** no chat ficam liberadas no Gratuito.
- **Nome:** "fornecedor" virou "Quem oferece" (e "contratante", "Quem precisa") nos textos.
Veja `RELATORIO-LOJAS.md`, Parte 2.
