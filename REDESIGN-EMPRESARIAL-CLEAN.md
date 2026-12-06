# Redesign visual — Agrovink Empresarial Clean

Esta entrega aplica uma primeira etapa de redesign visual sem alterar os fluxos de API, autenticação, pedidos ou navegação por rotas.

## Principais mudanças
- Nova paleta clara: fundo branco natural, verde floresta institucional, cinzas suaves e bordas discretas.
- Página inicial reorganizada com marca, saudação, busca em destaque e categorias.
- Categorias apresentadas em cartões neutros com ações separadas para encontrar e anunciar.
- Busca e navegação inferior adaptadas ao tema claro.
- Componentes compartilhados e telas internas ajustados para superfícies claras.

## Arquivos centrais alterados
- `app/src/tema.js`
- `app/src/app/(abas)/inicio.js`
- `app/src/app/(abas)/buscar.js`
- `app/src/app/(abas)/_layout.js`
- `app/src/componentes/GridAcoes.js`
- `app/src/componentes/BannerRotativo.js`
- `app/src/componentes/marketplace.js`
- `app/src/componentes/Tela.js`
- `app/src/componentes/ui.js`

## Observação
Esta é uma primeira passada de interface. O projeto ainda precisa ser aberto no ambiente de desenvolvimento, testado em Android/iOS/web e revisado tela por tela. A marca aparece como `AGROVINC` em alguns textos existentes (inclusive termos e mensagens); confirme a grafia jurídica/comercial antes de padronizar esses textos.
