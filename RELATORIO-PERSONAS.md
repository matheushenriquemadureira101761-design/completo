# Relatório: o app visto por quem nunca usou (2/12/2026)

Como foi feito: subi o servidor de verdade com dados de exemplo (uma colheitadeira, um trator e um baú de mudanças) e o app no navegador do tamanho de um celular. Percorri o caminho como duas pessoas leigas, tocando e digitando, sem ler o código antes. Depois comparei com o que o código faz e corrigi o que dava para corrigir com segurança.

Limites do teste: o navegador de teste não conseguiu digitar no campo do código de 6 números (é um campo especial); entrei por uma sessão criada pelo servidor. Não testei em celular de verdade, nem o fluxo de anunciar de ponta a ponta, nem leitura com letra grande do sistema.

---

## Pessoa 1: Carlos, produtor rural em Água Boa, precisa de uma colhedeira

| # | O que ele faz | O que acontece | Veredito |
|---|---------------|----------------|----------|
| 1 | Abre o app e toca **"Explorar sem cadastro"** | Ia para o início e era **jogado na tela de criar conta**. Promessa quebrada | **Corrigido** (ver 1 abaixo) |
| 2 | Resolve criar conta: nome, celular, cidade | Cidade aceita sem acento ("Agua Boa") e mostra as duas Águas Boas, com o estado. Mensagem "falta: cidade, aceite os termos" é clara | Bom |
| 3 | Pede código | Tela do código é clara ("abra o WhatsApp… é só tocar nele"), tem "Colar código" e "Reenviar" | Bom |
| 4 | Já dentro, vê o início | Boa noite, Carlos. Busca, dois cartões grandes (Cargas Gerais, Agronegócio) | Bom (depois do novo visual) |
| 5 | Digita **"colhedeira"** (como se fala no campo) | **"Nada encontrado"**, mesmo com a Colheitadeira John Deere na própria cidade dele | **Corrigido** (ver 2) |
| 6 | Digita "colheitadeira" | Acha: foto (ilustração), preço R$ 450/hora, "na sua cidade", "Disponível hoje" | Bom |
| 7 | Abre o anúncio | Título, preço, características, quem é o dono, selos | Bom |
| 8 | Toca "Pedir orçamento" | Formulário curto: quando precisa + uma frase opcional | Bom, mas faltava dizer **onde e quanto** (ver 5) |
| 9 | Envia | "Pedido enviado! Você vê em Pedidos". Termina | Bom |

## Pessoa 2: uma moça que só quer levar uma geladeira para Nova Xavantina

| # | O que ela faz | O que acontece | Veredito |
|---|---------------|----------------|----------|
| 1 | Toca "Cargas Gerais" | Vai para a busca já nesse segmento, com exemplo certo ("transportar uma geladeira para Nova Xavantina") | Bom |
| 2 | Digita "levar uma geladeira para Nova Xavantina" | Entende: mostra "Para Nova Xavantina - MT" e acha o baú de mudanças, que aceita eletrodoméstico | Muito bom |
| 3 | Abre o pedido de transporte | **Tinha que escolher de novo** a carga ("Geladeiras"), o destino e a origem, tudo que acabou de digitar | **Corrigido** (ver 3) |
| 4 | Se não achar ninguém | A tela só dizia "Nada encontrado" e terminava | **Corrigido** (ver 4) |

---

## O que corrigi

1. **Explorar sem cadastro** funciona de verdade: o app pergunta a cidade e o visitante vê lista e detalhe dos anúncios. Conversar, pedir orçamento, salvar e anunciar continuam exigindo conta, e o servidor confere isso (testado). Há um convite dourado "Crie sua conta grátis" no início.
2. **Busca perdoa erro e fala regional**: "colhedeira", "colheitadera", "tratro", "geladera" acham o que devem. Palavras curtas continuam exatas, para não inventar resultado (testado).
3. **O pedido já vem preenchido** com a carga, a origem e o destino que a pessoa acabou de digitar na busca (vale por 30 minutos).
4. **Busca sem resultado** oferece "Publicar o que preciso levar", para os motoristas da região responderem.
5. **Pedido de máquina ou serviço** pergunta "Onde e para quê?" com exemplo ("200 hectares de soja, fazenda a 20 km da cidade").
6. **Tela de boas-vindas**: botão e texto estavam escuros sobre foto escura (quase invisíveis) e a frase "Conectando quem faz o Agro acontecer" aparecia duas vezes. Corrigido.
7. **Minha conta** tinha 17 botões soltos. Agora são grupos: "O que eu faço aqui", "Para quem oferece serviço ou transporte", "Para quem precisa transportar", "Minha conta", "Ajuda e privacidade". "Gestão de frotas" só aparece para quem é do Pró ou de uma equipe.
8. Avisos do navegador sobre propriedades que só existem no celular.

---

## O que ainda não bate com a realidade (por prioridade)

### Alta
- **Quem precisa de uma máquina não consegue "publicar o que precisa".** Só existe pedido aberto para **transporte**. Um produtor que quer uma colheitadeira ou um pulverizador só pode procurar e pedir orçamento anúncio por anúncio. O natural é: "Preciso de colheitadeira, 200 hectares, semana que vem" e os donos de máquina responderem. É a mesma ideia das cargas abertas, para máquinas e serviços.
- **A conta gratuita morre em 7 dias.** Passado o teste, a conta é pausada e o app para de funcionar. O "plano Gratuito" (3 ofertas e 3 pedidos) só existe durante o teste. É a decisão pendente número 1 do relatório de lógica.
- **WhatsApp bloqueado no Gratuito**: o leigo espera ligar ou chamar. Hoje só tem o chat interno, que ele talvez nem abra. A mensagem "WhatsApp a partir do Plano Básico" explica, mas pode soar como "me cobraram para falar com quem eu quero". Vale decidir como isso é apresentado.
- **Palavras que o leigo não entende**: "Na Estrada", "Retorno", "Fornecedor", "Pró", "Gestão de frotas", "ofertas ativas". Sugestão de nomes mais claros: "Na Estrada" vira **"Minha viagem"** ("Vou de Querência para Nova Xavantina, tenho espaço"), "Fornecedor" vira **"Quem oferece"**.

### Média
- **Três lugares para "o que está acontecendo"**: Pedidos (aba), Meus negócios e Minhas conversas (dentro de Conta), mais Avisos. A pessoa não sabe onde olhar. Sugestão: uma só aba **"Atividade"** com pedidos, propostas, negócios e conversas, em ordem de data.
- **Preço por hora de máquina não diz o custo final.** O produtor pensa em hectares e em safra. Falta, no anúncio, um campo "quanto fica para 100 hectares?" ou "informe a área e veja a estimativa".
- **Cadastro pede "Criar senha (opcional)"**, que confunde e atrasa. Melhor tirar do cadastro e oferecer depois, em "Minha conta".
- **Não há tutorial curto de primeira vez** ("O que você quer fazer? Preciso levar algo / Preciso de uma máquina / Quero oferecer"). O relatório do projeto pede um tutorial opcional.
- **A busca mostra a distância até o motorista, não a rota**: "Nova Xavantina · 73 km" quer dizer a distância da cidade da pessoa até o anúncio. Para frete, quem procura espera ver "de onde busca e para onde leva".
- **Anunciar** (aba) é um formulário longo com muitas decisões para quem só quer "colocar meu trator para alugar". Não percorri de ponta a ponta. Sugestão: modo rápido em 3 passos (o que é, quanto cobra, foto) e o resto depois.
- **Anúncio sem foto** mostra um trator para tudo, inclusive colheitadeira. A foto real deveria ser quase obrigatória (aviso na hora de publicar).
- **"Denunciar" e "Bloquear"** aparecem em destaque no anúncio e assustam quem acabou de chegar. Melhor num menu pequeno "⋯".

### Baixa
- Letras de 11 a 13 px em vários textos de apoio: difícil para quem tem vista cansada. Vale oferecer tamanho maior.
- O início repete "Explore por categoria" logo depois dos dois cartões de segmento; é a mesma escolha duas vezes.
- Sem mapa nos resultados da busca (hoje só lista).
- O nome aparece como "AGROVINK" em alguns textos antigos e "AGROVINC" em outros (já havia essa dúvida de grafia).

## O que **não existe** no código e uma pessoa real vai pedir
1. Pedido aberto para **máquinas e serviços** (ver acima).
2. **Mapa** dos anúncios e das rotas na busca.
3. **Avaliar sem pedir orçamento** nunca será possível (de propósito), mas falta mostrar "não tem avaliações ainda" de um jeito que dê confiança (por exemplo, selo "identidade confirmada").
4. **Verificação de identidade** (documento do veículo, CNH, CNPJ) e selo "verificado".
5. **Pagamento dentro do app** (sinal, caução, pagamento da entrega). Hoje o dinheiro é combinado fora.
6. **Seguro e proteção da carga**, contestação e prazo de entrega (pendentes de decisão sua).
7. **Mensagem de voz e foto no chat**: o produtor rural fala mais do que digita.
8. **Idioma e leitura**: modo de letras grandes e botão de ouvir.
9. **Funciona com internet ruim**: não há modo "sem sinal" (anúncios já vistos, fila de envio). No campo isso pesa.

## Teste automático
159 testes do servidor passam (os 3 novos cobrem o modo visitante). O app compila para web.

---

## Atualização (2/12/2026, noite): o que da lista "não existe" foi feito

171 testes do servidor passam; o app e o painel compilam. Nada disso foi testado em celular de verdade.

| Item da lista | Situação |
|---|---|
| 1. Pedido aberto para máquinas e serviços | **Feito.** "Preciso de..." (início e Conta): categoria, o que, quanto, período no calendário, detalhes. Quem tem anúncio da mesma categoria perto recebe aviso (push + caixa de avisos), responde com valor, o dono aceita uma resposta e vira negócio (as outras são recusadas). Conta no limite de 3 pedidos do Gratuito (minha decisão, a confirmar). Busca sem resultado leva para cá. |
| 2. Mapa dos anúncios/rotas na busca | **Não feito.** Falta incluir latitude/longitude nos resumos e uma alternância lista/mapa. |
| 3 e 4. Verificação de identidade e selo | **Feito.** A pessoa envia foto da CNH/RG/CNPJ/CRLV; fica guardada no banco, nunca pública; a equipe vê só no painel (aba Verificações), aprova ou recusa com motivo; o arquivo é apagado após a decisão. Selo "✓ Verificado" no anúncio. **Limite:** é conferência humana, sem consulta a base oficial (Serpro, Receita, Denatran). |
| 5. Pagamento dentro do app | **Não feito, de propósito.** Exige decisão sua (Pix próprio? intermediador como Mercado Pago/Pagar.me? quem segura o dinheiro? taxa?) e conta num prestador. |
| 6. Seguro, contestação, prazo | **Não feito.** Pendente de decisão de negócio. |
| 7. Voz e foto no chat | **Não feito.** Precisa de armazenamento de mídia (hoje as fotos de anúncio já têm um caminho; o chat ainda não) e a lib de áudio. |
| 8. Letras grandes e ouvir | **Parcial.** Botão "🔊 Ouvir" no anúncio (voz em português, via expo-speech). O app já acompanha o tamanho de letra que a pessoa escolheu no sistema do celular; **não há um seletor próprio** dentro do app. |
| 9. Internet ruim | **Parcial.** Se a rede cai, as consultas já vistas continuam aparecendo e uma faixa avisa "Sem conexão". No celular o cache vale enquanto o app está aberto (guardar em disco exige a lib async-storage); no navegador sobrevive. Sair da conta apaga o cache. **Não há fila de envio** (enviar sem rede falha com aviso). |

### Achados desta rodada (para você decidir)
- Já existia uma tabela `verificacoes` (códigos de login). A de documentos se chama `documentos_identidade`.
- O Gratuito continua morrendo depois dos 7 dias (decisão pendente nº 1).
- Para o aviso de "Preciso de..." chegar, o fornecedor precisa ter um anúncio ativo da mesma categoria e o título do pedido compartilhar ao menos uma palavra-chave com o anúncio. É uma regra simples; pode ficar restritiva ou frouxa demais com dados reais.

---

## Atualização 3 (2/12/2026): os itens "fáceis" que sobraram

176 testes do servidor passam; o app compila para web. **Nada disso foi testado em celular de verdade** (microfone, câmera, mapa nativo e voz precisam de aparelho).

- **Decisão do dono:** o app não recebe pagamento; o acerto é direto entre as partes e a receita vem só dos planos. Pagamento, caução e seguro saem da lista (ficou em memória do projeto).
- **Letras grandes:** Conta > Leitura > "Tamanho das letras" (Normal, Grande, Bem grande). Funciona trocando o `Text`/`TextInput` do app por versões que escalam (`metro.config.js` + `src/shim/react-native.js`). Não verifiquei visualmente em todas as telas: textos com altura fixa podem cortar no "Bem grande".
- **Fila de envio offline:** mensagem de texto escrita sem internet fica na conversa como "sem internet · sai quando voltar" e é enviada sozinha. O servidor ganhou chave de envio e não duplica se o app reenviar. No celular a fila vale com o app aberto; no navegador sobrevive ao fechar. Foto e voz não entram na fila (avisam que precisam de conexão).
- **Foto e voz no chat:** foto (câmera ou galeria, reduzida antes de enviar) e mensagem de voz (até 2 min, 1,5 MB). Ficam no banco e só os dois da conversa abrem. Migration 017.
- **Mapa na busca:** botão Lista/Mapa nos resultados, pino por anúncio na cidade dele. No navegador usa OpenStreetMap com Leaflet; no celular usa o mapa nativo (precisa da chave do Google Maps no Android).

### Decisões suas que esta rodada abriu
1. **Foto e voz no Gratuito:** hoje valem para todos (`MIDIA_NO_GRATUITO = true` em `backend/src/lib/planos.js`). O filtro de contato só lê texto; uma pessoa pode mostrar um telefone numa foto ou falar num áudio e driblar a venda do WhatsApp. Trocar para `false` limita foto e voz ao Básico.
2. Nada de moderação de foto/voz ainda (a equipe não vê esse conteúdo no painel, de propósito, por privacidade).
3. O app pedia câmera/galeria sem textos de permissão no `app.json` (a Apple recusa); adicionei os textos do `expo-image-picker` e do microfone (`expo-audio`).

---

## Atualização 4 (2/12/2026): caminhada como grande produtor que também oferece serviço

Subi servidor + app no navegador (tamanho de celular), entrei como "Roberto, Fazenda Santa Aurora" (produtor grande que também aluga máquina) e percorri busca, anúncio, perfil, chat, corrida e conta. 180 testes do servidor passam.

**Achados e correções**
1. **Cidade escrita errada não achava nada** ("colheitadeira em Nova Chavantina" = 0 resultados; "Agoa Boa" também). Corrigido: a busca reconhece a cidade por pronúncia (Chavantina = Xavantina, Querencia, Quirência) e com 1 a 2 letras erradas, com ou sem "em/de/para". Palavras comuns ("trator velho") não viram cidade. Testado.
2. **Não havia logo nem foto de empresa** (só as iniciais). Agora: logo, nome da empresa, apresentação e até 8 fotos (editar em Conta > Editar meu perfil); o anúncio, a lista de busca, o chat e os negócios mostram a empresa e o logo; novo **perfil público** (toque em quem oferece) com selo, nota, negócios concluídos, fotos e anúncios. Visitante também vê. Migration 018. Sem foto, continua mostrando as iniciais.
3. **"Iniciar a corrida" não existia no chat** (só em Conta > Meus negócios, escondido). Agora o chat mostra o próximo passo do negócio: pedido recebido > "Ver o pedido e responder"; negócio fechado > "Iniciar a corrida" (motorista); em andamento > "Abrir o mapa" (motorista) / "Acompanhar no mapa" (cliente); "Informar a entrega"; "Confirmar que recebi"; "Avaliar".
4. **Tela do motorista vazia**: agora mostra o trajeto combinado, botão "Abrir a rota no mapa do celular" (navegação do Google Maps) e "Cheguei: informar a entrega".
5. **Tela do cliente vazia antes da 1ª posição**: agora mostra o trajeto por estrada (km e tempo) enquanto espera o caminhão.
6. Texto "na sua cidade de você" corrigido; Conta ganhou cabeçalho com logo e nome da empresa.

**Limites do que consegui conferir**
- O navegador de teste não dá permissão de localização, então o envio de GPS e o mapa com o caminhão andando **não foram vistos**; o quadro do mapa (OpenStreetMap) apareceu vazio no navegador de teste, que pode bloquear sites externos. Precisa de teste num celular.
- Câmera, microfone e voz: só em celular.
- Visual: conferi início, busca, anúncio, perfil, chat, transporte, conta e editar perfil. Não conferi Anunciar, Planos, Oportunidades e Verificação em tela.

**Para você decidir**
- Quem oferece é "Fornecedor"? O perfil usa "Quem oferece" / "O que oferece"; o resto do app ainda diz "fornecedor" em alguns botões.
- No chat do Gratuito, o botão "Iniciar a corrida" funciona, mas o GPS para o cliente só vale se ele tiver o Básico.

## Atualização 5 — Calculadora de frete (Plano Básico)

- Nova tela `calculadora-frete` (Conta e atalho no Início). Incluída no **Plano Básico** (e Pró); no Gratuito aparece um convite para assinar.
- Regras: combustível = distância ÷ consumo × preço; custo total = combustível + manutenção + pneus + pedágios + outros; lucro = custo × margem%; frete = custo + lucro. Distância usada exatamente como digitada (sem ×2).
- Painel "Seu lucro de verdade" desconta todos os custos informados, nunca só o combustível.
- Validação de vazio, negativo, zero e valores absurdos. Botões "Novo cálculo" e "Limpar".
- Conferido no navegador: 376 km, R$ 6,00/L, 2 km/L, 20%, pedágio R$ 80 → frete R$ 1.449,60, lucro R$ 241,60.
- A trava é pelo plano (flag `calculadoraFrete` em `/me`); a conta roda no aparelho.
- Testes: 181 backend + 13 app passando.

## Atualização 6 — Aviso automático de motorista na rota

- Quem tem cidade no cadastro passa a ser avisado sozinho quando um motorista publica rota que passa a até 80 km da cidade (sem criar alerta).
- O primeiro aviso explica ("pode pedir um orçamento") e pergunta se quer continuar; botões: Pedir orçamento, Sim continuar, Não quero. Depois vêm avisos curtos, no máximo um por dia por pessoa.
- Na Estrada mostra "Você já é avisado sobre <cidade>" com "Parar esses avisos". Alerta manual de outras cidades continua.
- Banco: migração 019 (usuarios.aviso_rota, aviso_rota_em). Rotas GET/POST /estrada/avisos. Testes: 184 backend.

---

## Atualização de 02/12/2026 (decisões do dono)

Estas decisões que estavam pendentes neste relatório **foram respondidas** e já estão no código:
- **O plano Gratuito agora é para sempre.** Depois dos 7 dias de teste (ou se a assinatura vencer), a pessoa **volta ao Gratuito** e continua usando o app. Não existe mais "acesso pausado".
- **Nos 7 primeiros dias** a pessoa usa as vantagens do plano Básico.
- **Preços:** Básico R$ 44,90 por mês e Pró R$ 119,90 por mês.
- **"Preciso de…"** conta nos 3 pedidos ativos do Gratuito. **Foto e voz** no chat ficam liberadas no Gratuito.
- **Nome:** "fornecedor" virou "Quem oferece" (e "contratante", "Quem precisa") nos textos.
Veja `RELATORIO-LOJAS.md`, Parte 2.
