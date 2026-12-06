// Entrada do app. Antes de carregar as telas, aplica a aparência escolhida pela equipe (cores, letras, modelo da tela inicial),
// porque os estilos das telas são criados uma única vez, quando cada arquivo é lido.
import { carregarAparencia } from './src/servicos/aparencia';
import './src/servicos/letras'; // aplica o tamanho das letras também no navegador

carregarAparencia()
  .catch(() => {})
  .finally(() => { require('expo-router/entry'); });
