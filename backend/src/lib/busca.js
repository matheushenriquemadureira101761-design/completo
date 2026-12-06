// Busca inteligente (versão 1, sem IA paga): palavras-chave, sinônimos, segmentos e cidades de origem/destino.
// Tudo aqui é função pura — não mexe em banco nem em rede — para poder ser testada sozinha.
import { normalizarTexto, listaCidades } from './validacao.js';

// ---------------- Segmentos ----------------
export const SEGMENTOS = { cargas_gerais: 'Cargas Gerais', agronegocio: 'Agronegócio' };
/** Segmento gravado no anúncio. "ambos" = serve aos dois (só vale quando as características permitem). */
export const SEGMENTOS_ANUNCIO = ['cargas_gerais', 'agronegocio', 'ambos'];

/** Texto de apoio de cada segmento: exemplos e sugestões mudam conforme o segmento escolhido. */
export const AJUDA_SEGMENTO = {
  cargas_gerais: {
    nome: 'Cargas Gerais',
    exemplo: 'Ex.: transportar uma geladeira para Nova Xavantina',
    sugestoes: ['Mudança', 'Geladeira', 'Móveis', 'Material de construção', 'Entrega'],
  },
  agronegocio: {
    nome: 'Agronegócio',
    exemplo: 'Ex.: transportar soja de Água Boa',
    sugestoes: ['Soja', 'Caminhão graneleiro', 'Prancha', 'Trator', 'Pulverização'],
  },
  tudo: {
    nome: 'Pesquisar tudo',
    exemplo: 'Ex.: frete, trator, mudança, colheita...',
    sugestoes: ['Frete', 'Trator', 'Mudança', 'Soja'],
  },
};

export function segmentoValido(s) {
  return s === 'cargas_gerais' || s === 'agronegocio' ? s : null; // qualquer outra coisa = "Pesquisar tudo"
}

/** O anúncio aparece neste segmento? (sem segmento escolhido, aparece sempre) */
export function anuncioNoSegmento(segmentoDoAnuncio, segmentoBuscado) {
  if (!segmentoBuscado) return true;
  return segmentoDoAnuncio === 'ambos' || segmentoDoAnuncio === segmentoBuscado;
}

// ---------------- Vocabulário ----------------
const PALAVRAS_SEGMENTO = {
  cargas_gerais: ['geladeira', 'refrigerador', 'freezer', 'fogao', 'sofa', 'colchao', 'movel', 'moveis', 'mudanca', 'mudancas',
    'eletrodomestico', 'cimento', 'tijolo', 'areia', 'entrega', 'encomenda', 'material de construcao'],
  agronegocio: ['soja', 'milho', 'trigo', 'graos', 'grao', 'algodao', 'cana', 'gado', 'boi', 'adubo', 'fertilizante', 'calcario',
    'semente', 'sementes', 'safra', 'trator', 'colheitadeira', 'plantadeira', 'graneleiro', 'prancha', 'pulverizador', 'pulverizacao',
    'colheita', 'plantio', 'implemento', 'implementos'],
};

// Cada grupo é uma ideia: quem digita qualquer palavra do grupo encontra anúncios com qualquer outra.
// Só entram sinônimos de verdade — "soja" acha graneleiro, mas "geladeira" nunca acha graneleiro.
const GRUPOS_SINONIMOS = [
  ['geladeira', 'refrigerador', 'freezer', 'eletrodomestico', 'eletrodomesticos'],
  ['mudanca', 'mudancas', 'moveis', 'movel', 'residencial'],
  ['soja', 'graos', 'grao', 'milho', 'trigo', 'graneleiro', 'graneleira', 'safra'],
  ['caminhao', 'truck', 'carreta', 'cavalo mecanico'],
  ['prancha', 'cegonha', 'maquina pesada', 'maquinas pesadas'],
  ['pulverizacao', 'pulverizador', 'pulverizar', 'drone'],
  ['colheita', 'colheitadeira', 'colhedeira', 'colheitadora', 'colhedora', 'colher'],
  ['pulverizador', 'pulverizadora', 'pulverizacao', 'pulverizar', 'aplicacao', 'aplicar'],
  ['trator', 'tratores', 'tratorista'],
  ['mudanca', 'mudancas', 'carreto', 'carretos'],
  ['plantio', 'plantadeira', 'plantar'],
  ['material de construcao', 'construcao', 'cimento', 'tijolo', 'areia', 'pedra'],
  ['entrega', 'entregas', 'encomenda', 'encomendas'],
];

// Palavra dita → tipo de carga (ids de lib/veiculos.js). Serve para conferir se o veículo aceita aquela carga,
// em vez de só achar a palavra "caminhão" no anúncio.
const CARGA_DA_PALAVRA = {
  geladeira: 'eletrodomesticos', refrigerador: 'eletrodomesticos', freezer: 'eletrodomesticos', fogao: 'eletrodomesticos', eletrodomestico: 'eletrodomesticos', eletrodomesticos: 'eletrodomesticos',
  sofa: 'moveis', colchao: 'moveis', movel: 'moveis', moveis: 'moveis', guarda: 'moveis',
  mudanca: 'mudancas', mudancas: 'mudancas',
  cimento: 'material_construcao', tijolo: 'material_construcao', areia: 'material_construcao', pedra: 'material_construcao', telha: 'material_construcao',
  encomenda: 'encomendas', encomendas: 'encomendas', entrega: 'encomendas', entregas: 'encomendas',
  soja: 'graos', milho: 'graos', trigo: 'graos', graos: 'graos', grao: 'graos', algodao: 'graos', arroz: 'graos', feijao: 'graos',
  adubo: 'insumos', fertilizante: 'insumos', calcario: 'insumos', semente: 'insumos', sementes: 'insumos', racao: 'insumos',
  trator: 'maquinas', colheitadeira: 'maquinas', plantadeira: 'maquinas', pulverizador: 'maquinas', escavadeira: 'maquinas', retroescavadeira: 'maquinas',
  gado: 'animais', boi: 'animais', bois: 'animais', bezerro: 'animais', bezerros: 'animais', cavalo: 'animais',
  combustivel: 'liquidos', diesel: 'liquidos', etanol: 'liquidos', leite: 'liquidos', vinhaca: 'liquidos',
};

// Palavras que só ligam a frase; não servem para procurar.
const SEM_VALOR = new Set(['um', 'uma', 'uns', 'umas', 'o', 'a', 'os', 'as', 'de', 'da', 'do', 'das', 'dos', 'para', 'pra', 'pro', 'em', 'na', 'no',
  'nas', 'nos', 'ate', 'com', 'e', 'que', 'meu', 'minha', 'preciso', 'precisa', 'quero', 'queria', 'procuro', 'busco', 'achar', 'encontrar',
  'por', 'favor', 'saindo', 'partindo', 'rumo', 'ao', 'aos', 'sobre']);
// Dizem que a pessoa quer levar algo de um lugar a outro: isso aponta para a categoria Fretes.
const VERBOS_TRANSPORTE = new Set(['transportar', 'transporte', 'levar', 'carregar', 'frete', 'fretes', 'carreto', 'mudar']);
const PARA_DESTINO = new Set(['para', 'pra', 'ate', 'rumo']);
const DE_ORIGEM = new Set(['de', 'da', 'do', 'saindo', 'partindo', 'em', 'na', 'no']);

// ---------------- Cidades no meio da frase ----------------
/**
 * Chave de pronúncia: "Chavantina" e "Xavantina" dão a mesma chave, assim como "Querencia"/"Kerencia", "Agoa"/"Agua" não (essa o erro de 1 letra pega).
 * Serve para achar a cidade mesmo quando a pessoa escreve como fala.
 */
export function chaveFonetica(texto) {
  return normalizarTexto(texto)
    .replace(/ch|sh/g, 'x').replace(/ph/g, 'f').replace(/h/g, '')
    .replace(/qu/g, 'k').replace(/c(?=[ei])/g, 's').replace(/c/g, 'k').replace(/ss|z/g, 's')
    .replace(/y/g, 'i').replace(/w/g, 'v').replace(/(.)+/g, '$1');
}

let _indiceCidades = null;
function indiceCidades() {
  if (_indiceCidades) return _indiceCidades;
  _indiceCidades = new Map();
  _indiceCidades.fonetico = new Map();
  _indiceCidades.porTokens = new Map(); // nº de palavras → [{ chave, candidatas }] (para tolerar 1 ou 2 letras erradas)
  let maior = 1;
  for (const c of listaCidades()) {
    if (c.nomeNorm.length < 4) continue; // nomes muito curtos dão falso positivo
    if (!_indiceCidades.has(c.nomeNorm)) _indiceCidades.set(c.nomeNorm, []);
    _indiceCidades.get(c.nomeNorm).push(c);
    maior = Math.max(maior, c.nomeTokens.length);
  }
  for (const [nome, candidatas] of _indiceCidades) {
    const chave = chaveFonetica(nome);
    if (!_indiceCidades.fonetico.has(chave)) _indiceCidades.fonetico.set(chave, []);
    _indiceCidades.fonetico.get(chave).push(...candidatas);
    const n = candidatas[0].nomeTokens.length;
    if (!_indiceCidades.porTokens.has(n)) _indiceCidades.porTokens.set(n, []);
    _indiceCidades.porTokens.get(n).push({ chave, candidatas });
  }
  _indiceCidades.maiorNome = maior;
  return _indiceCidades;
}

/** Acha a cidade pelo que foi digitado: exato, depois pela pronúncia, depois com 1 (ou 2, em nomes longos) letras erradas. */
function acharCidade(indice, nome, { tolerante = true } = {}) {
  const exato = indice.get(nome);
  if (exato) return exato;
  const chave = chaveFonetica(nome);
  const fon = indice.fonetico.get(chave);
  if (fon) return fon;
  if (!tolerante || chave.length < 6) return null;
  const max = chave.length >= 11 ? 2 : 1;
  let melhor = null; let melhorD = max + 1;
  for (const cand of indice.porTokens.get(nome.split(' ').length) ?? []) {
    if (Math.abs(cand.chave.length - chave.length) > max) continue;
    const d = distanciaDeEdicao(chave, cand.chave, max);
    if (d < melhorD) { melhorD = d; melhor = cand.candidatas; }
  }
  return melhor;
}

/** Escolhe entre cidades de mesmo nome: a do estado citado, depois a do estado da pessoa, depois a capital. */
function escolherCidade(candidatas, ufCitada, ufDaPessoa) {
  return candidatas.find((c) => c.ufNorm === ufCitada)
    ?? candidatas.find((c) => ufDaPessoa && c.uf === ufDaPessoa)
    ?? candidatas.find((c) => c.capital)
    ?? candidatas[0];
}

// ---------------- Interpretação ----------------
/**
 * Lê a frase digitada e separa o que importa.
 * "transportar soja de Água Boa" → termos [soja], origem Água Boa, categoria Fretes, segmento Agronegócio.
 */
export function interpretarBusca(texto, { ufDaPessoa = null } = {}) {
  const tokens = normalizarTexto(texto ?? '').split(' ').filter(Boolean);
  const usado = new Array(tokens.length).fill(false);
  const indice = indiceCidades();
  let origem = null;
  let destino = null;

  for (let i = 0; i < tokens.length; i++) {
    const papel = PARA_DESTINO.has(tokens[i]) ? 'destino' : DE_ORIGEM.has(tokens[i]) ? 'origem' : null;
    if (!papel || (papel === 'destino' && destino) || (papel === 'origem' && origem)) continue;
    for (let n = Math.min(indice.maiorNome, tokens.length - i - 1); n >= 1; n--) {
      const nome = tokens.slice(i + 1, i + 1 + n).join(' ');
      const candidatas = acharCidade(indice, nome);
      if (!candidatas) continue;
      const proximo = tokens[i + 1 + n];
      const ufCitada = proximo && /^[a-z]{2}$/.test(proximo) && candidatas.some((c) => c.ufNorm === proximo) ? proximo : null;
      const c = escolherCidade(candidatas, ufCitada, ufDaPessoa);
      const certeza = candidatas.length === 1 || !!ufCitada || c.uf === ufDaPessoa;
      const achada = { nome: c.nome, uf: c.uf, ...(certeza ? {} : { ambigua: true }) }; // ambígua: a tela pode perguntar o estado
      if (papel === 'destino') destino = achada; else origem = achada;
      usado[i] = true;
      for (let k = 0; k < n + (ufCitada ? 1 : 0); k++) usado[i + 1 + k] = true;
      break;
    }
  }

  // Cidade citada sem "em/de/para" ("colheitadeira Querencia"): só por nome igual ou pronúncia igual, e só nomes mais longos, para não confundir com palavra comum.
  if (!origem || !destino) {
    for (let i = 0; i < tokens.length && !(origem && destino); i++) {
      if (usado[i]) continue;
      for (let n = Math.min(indice.maiorNome, tokens.length - i); n >= 1; n--) {
        if (usado.slice(i, i + n).some(Boolean)) continue;
        const nome = tokens.slice(i, i + n).join(' ');
        if (n === 1 && nome.length < 7) continue;
        const candidatas = acharCidade(indice, nome, { tolerante: n >= 2 }); // com 2+ palavras também tolera letra errada
        if (!candidatas) continue;
        const proximo = tokens[i + n];
        const ufCitada = proximo && /^[a-z]{2}$/.test(proximo) && candidatas.some((c) => c.ufNorm === proximo) ? proximo : null;
        const c = escolherCidade(candidatas, ufCitada, ufDaPessoa);
        const certeza = candidatas.length === 1 || !!ufCitada || c.uf === ufDaPessoa;
        const achada = { nome: c.nome, uf: c.uf, ...(certeza ? {} : { ambigua: true }) };
        if (!origem) origem = achada; else destino = achada;
        for (let k = 0; k < n + (ufCitada ? 1 : 0); k++) usado[i + k] = true;
        break;
      }
    }
  }

  const restantes = tokens.filter((_, i) => !usado[i]);
  const querTransportar = restantes.some((t) => VERBOS_TRANSPORTE.has(t));
  const termos = [...new Set(restantes.filter((t) => !SEM_VALOR.has(t) && !VERBOS_TRANSPORTE.has(t)))];
  const textoSemVerbos = termos.join(' ');

  // Segmento que a frase sugere (só ajuda a ordenar quando a pessoa não escolheu nenhum).
  const pontos = { cargas_gerais: 0, agronegocio: 0 };
  for (const seg of Object.keys(pontos)) {
    pontos[seg] = PALAVRAS_SEGMENTO[seg].filter((p) => (p.includes(' ') ? textoSemVerbos.includes(p) : termos.includes(p))).length;
  }
  const segmentoSugerido = pontos.cargas_gerais === pontos.agronegocio ? null : pontos.cargas_gerais > pontos.agronegocio ? 'cargas_gerais' : 'agronegocio';

  const cargas = [...new Set(termos.map((t) => CARGA_DA_PALAVRA[t]).filter(Boolean))];

  return {
    termos,
    cargas, // tipos de carga que a pessoa citou; veículo cadastrado precisa aceitar todos
    grupos: termos.map(sinonimosDe),
    // Só as palavras que não são carga: num anúncio com veículo cadastrado, a carga é conferida pelo veículo, não pelo texto do anúncio.
    gruposSemCarga: termos.filter((t) => !CARGA_DA_PALAVRA[t]).map(sinonimosDe),
    origem,
    destino,
    categoriaSugerida: querTransportar || destino ? 'fretes' : null, // "trator de Sorriso" não é frete; "levar X para Y" é
    segmentoSugerido,
  };
}

/** Palavra digitada + sinônimos verdadeiros dela. */
export function sinonimosDe(termo) {
  const grupo = GRUPOS_SINONIMOS.find((g) => g.includes(termo));
  return grupo ? [...new Set([termo, ...grupo])] : [termo];
}

/**
 * Confere o texto do anúncio contra a busca. Cada ideia digitada precisa aparecer (ela mesma ou um sinônimo).
 * Devolve `casa` (todas as ideias presentes) e `exatas` (quantas apareceram do jeito que a pessoa digitou) para ordenar.
 */
export function casarTexto(textoNormalizado, grupos) {
  let exatas = 0;
  let palavras = null; // só calculado se precisar do "quase igual"
  for (const g of grupos) {
    if (g.some((s) => textoNormalizado.includes(s))) { if (textoNormalizado.includes(g[0])) exatas++; continue; }
    // Quem digita com erro de letra ("colhedeira", "tratro", "geladera") ainda acha: palavra do anúncio a 1 ou 2 letras de distância.
    palavras ??= textoNormalizado.split(' ');
    if (!g.some((s) => palavras.some((p) => quaseIgual(p, s)))) return { casa: false, exatas: 0 };
  }
  return { casa: true, exatas };
}

/** Distância de edição limitada (inserir, apagar, trocar, inverter 2 letras). Rápida: desiste cedo. */
export function distanciaDeEdicao(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  let antes = null;
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (antes && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, antes[j - 2] + 1);
      atual[j] = v; if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    antes = anterior; anterior = atual;
  }
  return anterior[b.length];
}

/** Palavras curtas têm que ser exatas; de 5 a 8 letras aceita 1 erro; de 9 letras em diante, 2. */
export function quaseIgual(palavra, termo) {
  if (termo.length < 5 || palavra.length < 4) return false;
  const max = termo.length >= 9 ? 2 : 1;
  return distanciaDeEdicao(palavra, termo, max) <= max;
}
