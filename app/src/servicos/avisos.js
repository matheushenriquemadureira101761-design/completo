// Para onde cada aviso leva quando a pessoa toca nele (na caixa de avisos ou no push). Função pura.
export function destinoDoAviso({ tipo, dados = {} }) {
  switch (tipo) {
    case 'chat': return dados.conversaId ? `/chat/${dados.conversaId}` : '/conversas';
    case 'rota': return dados.cargaId ? `/carga/${dados.cargaId}` : '/estrada';
    case 'carga': return dados.rotaId ? `/retorno/${dados.rotaId}` : '/estrada';
    case 'demanda': return '/oportunidades';
    case 'demanda_resposta': return dados.demandaId ? `/preciso/${dados.demandaId}` : '/preciso';
    case 'verificacao': return '/verificacao';
    case 'frota': return '/frota';
    case 'novo_orcamento': return '/pedidos';
    case 'seguranca': return '/editar-perfil';
    default: return null;
  }
}
