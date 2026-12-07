// Catálogo de veículos e regras de compatibilidade, compartilhado entre o servidor e o app.
// Este arquivo é copiado igual para app/src/lib/veiculos.js — mantenha os dois iguais.
// Função pura: sem banco, sem rede.

export const SEGMENTOS_VEICULO = ['cargas_gerais', 'agronegocio'];

/** Tipos de carga que um veículo pode aceitar. */
export const CARGAS = {
  moveis: { nome: 'Móveis', segmento: 'cargas_gerais' },
  eletrodomesticos: { nome: 'Geladeiras e eletrodomésticos', segmento: 'cargas_gerais' },
  mudancas: { nome: 'Mudanças', segmento: 'cargas_gerais' },
  material_construcao: { nome: 'Material de construção', segmento: 'cargas_gerais' },
  encomendas: { nome: 'Encomendas e entregas', segmento: 'cargas_gerais' },
  graos: { nome: 'Grãos', segmento: 'agronegocio' },
  insumos: { nome: 'Adubo, sementes e insumos', segmento: 'agronegocio' },
  maquinas: { nome: 'Máquinas e implementos', segmento: 'agronegocio' },
  animais: { nome: 'Animais', segmento: 'agronegocio' },
  liquidos: { nome: 'Líquidos a granel', segmento: 'agronegocio' },
};

/**
 * Cada tipo diz: quais segmentos pode atender, que cargas pode aceitar, quais campos aparecem e a capacidade mínima/máxima.
 * `segmentos` com mais de um item = dúvida: o dono precisa confirmar em quais atua (o sistema não adivinha).
 */
export const TIPOS_VEICULO = {
  moto: {
    nome: 'Moto com carretinha', segmentos: ['cargas_gerais'], cargas: ['encomendas', 'moveis'], rotuloCapacidade: 'Quanto a carretinha carrega',
    campos: ['capacidade', 'comprimento'], capacidadeKg: [50, 400],
  },
  carretinha: {
    nome: 'Carro com carretinha', rotuloCapacidade: 'Quanto a carretinha carrega', segmentos: ['cargas_gerais'], cargas: ['moveis', 'eletrodomesticos', 'mudancas', 'material_construcao', 'encomendas'],
    campos: ['capacidade', 'comprimento', 'largura'], capacidadeKg: [100, 1500],
  },
  utilitario: {
    nome: 'Utilitário, picape ou van', segmentos: ['cargas_gerais'], cargas: ['moveis', 'eletrodomesticos', 'mudancas', 'material_construcao', 'encomendas'],
    campos: ['capacidade', 'comprimento'], capacidadeKg: [100, 1500],
  },
  bau: {
    nome: 'Caminhão baú', eixos: [2, 3, 4], segmentos: ['cargas_gerais'], cargas: ['moveis', 'eletrodomesticos', 'mudancas', 'encomendas'],
    campos: ['capacidade', 'comprimento', 'altura'], capacidadeKg: [500, 40000],
  },
  sider: {
    nome: 'Carreta sider', eixos: [3, 4, 5, 6], segmentos: ['cargas_gerais', 'agronegocio'], cargas: ['moveis', 'eletrodomesticos', 'encomendas', 'material_construcao', 'insumos'],
    campos: ['capacidade', 'comprimento'], capacidadeKg: [5000, 50000],
  },
  carroceria: {
    nome: 'Caminhão carroceria aberta', eixos: [2, 3, 4], segmentos: ['cargas_gerais', 'agronegocio'], cargas: ['moveis', 'mudancas', 'material_construcao', 'insumos', 'maquinas'],
    campos: ['capacidade', 'comprimento'], capacidadeKg: [1000, 40000],
  },
  cacamba: {
    nome: 'Caçamba basculante', eixos: [2, 3, 4], segmentos: ['cargas_gerais', 'agronegocio'], cargas: ['material_construcao', 'insumos'],
    campos: ['capacidade'], capacidadeKg: [3000, 40000],
  },
  graneleiro: {
    nome: 'Caminhão ou carreta graneleira', eixos: [2, 3, 5, 6], segmentos: ['agronegocio'], cargas: ['graos', 'insumos'],
    campos: ['capacidade', 'comprimento'], capacidadeKg: [5000, 60000],
  },
  bitrem: {
    nome: 'Bitrem', eixos: [7, 9], segmentos: ['agronegocio'], cargas: ['graos', 'insumos'],
    campos: ['capacidade'], capacidadeKg: [30000, 60000],
  },
  rodotrem: {
    nome: 'Rodotrem', eixos: [9, 11], segmentos: ['agronegocio'], cargas: ['graos', 'insumos'],
    campos: ['capacidade'], capacidadeKg: [40000, 80000],
  },
  prancha: {
    nome: 'Prancha', eixos: [3, 4, 5, 6, 7, 9], segmentos: ['agronegocio'], cargas: ['maquinas'],
    campos: ['capacidade', 'comprimento', 'largura', 'altura'], capacidadeKg: [3000, 80000],
  },
  boiadeiro: {
    nome: 'Boiadeiro', eixos: [2, 3, 5, 6], segmentos: ['agronegocio'], cargas: ['animais'],
    campos: ['capacidade', 'comprimento'], capacidadeKg: [3000, 40000],
  },
  tanque: {
    nome: 'Caminhão-tanque', eixos: [2, 3, 5, 6], segmentos: ['agronegocio'], cargas: ['liquidos'],
    campos: ['capacidade'], capacidadeKg: [3000, 50000],
  },
};

export const CAMPOS = {
  capacidade: { nome: 'Capacidade de carga', unidade: 'kg' },
  comprimento: { nome: 'Comprimento da carroceria', unidade: 'm' },
  largura: { nome: 'Largura', unidade: 'm' },
  altura: { nome: 'Altura', unidade: 'm' },
};

export const STATUS_VEICULO = ['ativo', 'pausado', 'removido'];

const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));

/**
 * Confere os dados de um veículo e decide em quais segmentos ele aparece.
 * Devolve `{ erro, campo }` ou `{ dados }` limpos. Não grava nada.
 * `segmentosEscolhidos` só é necessário quando o tipo pode atender aos dois segmentos.
 */
export function validarVeiculo(entrada) {
  const tipo = TIPOS_VEICULO[entrada?.tipo];
  if (!tipo) return { erro: 'Escolha o tipo do veículo.', campo: 'tipo' };

  const marcaModelo = String(entrada.marcaModelo ?? '').trim().replace(/\s+/g, ' ');
  if (marcaModelo.length < 2) return { erro: 'Informe a marca e o modelo. Ex.: Mercedes-Benz Atego 2426.', campo: 'marcaModelo' };
  if (marcaModelo.length > 60) return { erro: 'Marca e modelo podem ter no máximo 60 letras.', campo: 'marcaModelo' };

  const dados = { tipo: entrada.tipo, marcaModelo, capacidadeKg: null, comprimentoM: null, larguraM: null, alturaM: null, eixos: null };

  // Eixos (só caminhões e carretas; opcional).
  if (tipo.eixos && entrada.eixos != null && entrada.eixos !== '') {
    const e = Number(entrada.eixos);
    if (!tipo.eixos.includes(e)) return { erro: `Para ${tipo.nome.toLowerCase()}, escolha o número de eixos da lista.`, campo: 'eixos' };
    dados.eixos = e;
  }

  // Só os campos que fazem sentido para o tipo escolhido são lidos; o resto é ignorado.
  if (tipo.campos.includes('capacidade')) {
    const kg = num(entrada.capacidadeKg);
    const [min, max] = tipo.capacidadeKg;
    if (!Number.isInteger(kg)) return { erro: 'Informe a capacidade de carga em quilos.', campo: 'capacidadeKg' };
    if (kg < min) return { erro: `Para ${tipo.nome.toLowerCase()}, a capacidade mínima é ${min.toLocaleString('pt-BR')} kg. Confira o tipo escolhido.`, campo: 'capacidadeKg' };
    if (kg > max) return { erro: `A capacidade máxima para ${tipo.nome.toLowerCase()} é ${max.toLocaleString('pt-BR')} kg. Confira o valor.`, campo: 'capacidadeKg' };
    dados.capacidadeKg = kg;
  }
  for (const [campo, chave, limite] of [['comprimento', 'comprimentoM', 30], ['largura', 'larguraM', 4], ['altura', 'alturaM', 5]]) {
    if (!tipo.campos.includes(campo)) continue;
    const v = num(entrada[chave]);
    if (v == null) continue; // medidas são opcionais
    if (!Number.isFinite(v) || v <= 0 || v > limite) return { erro: `${CAMPOS[campo].nome}: informe um valor entre 0,1 e ${limite} m.`, campo: chave };
    dados[chave] = Math.round(v * 100) / 100;
  }

  // Cargas aceitas: só as que o tipo permite. Sem escolha, vale o que o tipo normalmente leva.
  const pedidas = Array.isArray(entrada.cargas) ? [...new Set(entrada.cargas)] : tipo.cargas;
  if (!pedidas.length) return { erro: 'Escolha pelo menos um tipo de carga que o veículo aceita.', campo: 'cargas' };
  const fora = pedidas.find((c) => !tipo.cargas.includes(c));
  if (fora) return { erro: `${tipo.nome} não aceita "${CARGAS[fora]?.nome ?? fora}". Tire essa carga da lista.`, campo: 'cargas' };
  dados.cargas = pedidas;

  // Segmentos: o sistema classifica sozinho quando só há um possível; se houver dúvida, o dono confirma.
  let segmentos = tipo.segmentos;
  if (tipo.segmentos.length > 1) {
    const escolhidos = Array.isArray(entrada.segmentosEscolhidos) ? [...new Set(entrada.segmentosEscolhidos)] : [];
    if (!escolhidos.length) return { erro: `${tipo.nome} pode servir a Cargas Gerais, ao Agronegócio ou aos dois. Confirme em qual você atua.`, campo: 'segmentosEscolhidos', precisaConfirmar: true, opcoes: tipo.segmentos };
    if (escolhidos.some((s) => !tipo.segmentos.includes(s))) return { erro: 'Segmento inválido para este tipo de veículo.', campo: 'segmentosEscolhidos' };
    segmentos = escolhidos;
  }
  // Cada segmento só vale se alguma carga aceita pertence a ele.
  segmentos = segmentos.filter((s) => dados.cargas.some((c) => CARGAS[c]?.segmento === s));
  if (!segmentos.length) return { erro: 'As cargas escolhidas não combinam com o segmento. Confira as cargas aceitas.', campo: 'cargas' };
  dados.segmentos = segmentos;
  return { dados };
}

/** Segmento gravado no anúncio que usa este veículo: um dos dois, ou "ambos". */
export function segmentoDoAnuncio(segmentos) {
  return segmentos.length > 1 ? 'ambos' : segmentos[0];
}

/** O veículo está livre nesta data? Pausado/removido nunca está; "a partir de" e dias bloqueados contam. */
export function disponivelNaData(v, data) {
  if (v.status !== 'ativo') return false;
  if (v.disponivelEm && data < v.disponivelEm) return false;
  if ((v.indisponiveis ?? []).includes(data)) return false;
  return true;
}

/** O veículo aceita todas estas cargas? (lista vazia = a pessoa não disse a carga, então não restringe) */
export function aceitaCargas(v, cargas) {
  return cargas.every((c) => v.cargas.includes(c));
}
