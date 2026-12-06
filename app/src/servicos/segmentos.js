// Segmentos da AGROVINC: Cargas Gerais e Agronegócio. "tudo" = Pesquisar tudo (sem filtro de segmento).
// Os textos de ajuda mudam com o segmento: no Agronegócio nunca aparece exemplo de geladeira, e vice-versa.
export const SEGMENTOS = [
  { valor: 'tudo', nome: 'Pesquisar tudo', curto: 'Tudo', resumo: 'Em todas as categorias', icone: 'todos' },
  { valor: 'cargas_gerais', nome: 'Cargas Gerais', curto: 'Cargas Gerais', resumo: 'Mudanças, móveis, entregas e materiais', icone: 'fretes' },
  { valor: 'agronegocio', nome: 'Agronegócio', curto: 'Agronegócio', resumo: 'Grãos, máquinas, pranchas e serviços agrícolas', icone: 'maquinas' },
];

export const AJUDA_SEGMENTO = {
  tudo: {
    placeholder: 'Frete, trator, mudança, colheita...',
    exemplo: 'Ex.: frete, trator, mudança, colheita',
    sugestoes: ['Frete', 'Trator', 'Mudança', 'Soja'],
  },
  cargas_gerais: {
    placeholder: 'Ex.: transportar uma geladeira para Nova Xavantina',
    exemplo: 'Conte o que precisa levar e para onde.',
    sugestoes: ['Mudança', 'Geladeira', 'Móveis', 'Material de construção', 'Entrega'],
  },
  agronegocio: {
    placeholder: 'Ex.: transportar soja de Água Boa',
    exemplo: 'Conte a carga, o serviço ou a máquina que precisa.',
    sugestoes: ['Soja', 'Caminhão graneleiro', 'Prancha', 'Trator', 'Pulverização'],
  },
};

export const segmentoOuTudo = (s) => (s === 'cargas_gerais' || s === 'agronegocio' ? s : 'tudo');

/** O servidor só conhece cargas_gerais e agronegocio; "tudo" é o mesmo que não mandar segmento. */
export const segmentoParaApi = (s) => (s === 'cargas_gerais' || s === 'agronegocio' ? s : undefined);

/** Os cartões da tela inicial mandam "Máquina", "Frete" ou "Serviço"; a busca usa os nomes do servidor. */
export function categoriaDaTela(valor) {
  const c = String(valor || '').toLowerCase();
  if (c === 'frete' || c === 'fretes') return 'fretes';
  if (c === 'máquina' || c === 'maquina' || c === 'maquinas' || c === 'máquinas') return 'maquinas';
  if (c === 'implementos') return 'implementos';
  if (c === 'serviço' || c === 'servico' || c === 'servicos' || c === 'serviços') return 'servicos';
  return '';
}
