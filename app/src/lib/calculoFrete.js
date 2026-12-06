// Calculadora de frete: matemática pura (sem tela), para ficar testável e transparente.
// Regras: a distância é UMA só (não separa ida e volta, não multiplica por 2); todos os custos entram antes do lucro;
// lucro estimado = valor do frete menos TODOS os custos (nunca só o combustível).

/** Lê número digitado no jeito brasileiro: "5,89", "1.234,50", "376", "R$ 5,89". Vazio → null. Inválido → NaN. */
export function lerNumero(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : NaN;
  let t = String(texto ?? '').replace(/R\$|%|\s/g, '');
  if (t === '') return null;
  if (!/^-?[\d.,]+$/.test(t)) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 1.234 = mil duzentos e trinta e quatro
  if ((t.match(/\./g) ?? []).length > 1) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

const cent = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const reais = (n) => (Number.isFinite(n) ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—');
export const percentual = (n) => `${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
export const numeroBR = (n, casas = 2) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas });

const OBRIGATORIOS = [
  ['precoCombustivel', 'o preço do combustível'],
  ['consumo', 'o consumo médio'],
  ['distancia', 'a distância da viagem'],
  ['margem', 'a margem de lucro'],
];
const EXTRAS = ['manutencao', 'pneus', 'pedagios', 'outros'];
const LIMITE = { precoCombustivel: 100, consumo: 100, distancia: 100000, margem: 1000, extra: 10000000 };

/**
 * `campos`: texto (ou número) de cada campo. Devolve { erros: {campo: mensagem}, faltando: [campos vazios], pronto, ...resultado }.
 * Campos de custo extra vazios valem R$ 0,00. Os quatro principais são obrigatórios.
 */
export function calcularFrete(campos) {
  const erros = {};
  const faltando = [];
  const v = {};
  for (const [nome, rotulo] of OBRIGATORIOS) {
    const n = lerNumero(campos?.[nome]);
    if (n === null) { faltando.push(nome); continue; }
    if (Number.isNaN(n)) { erros[nome] = `Digite só números em ${rotulo}.`; continue; }
    if (n < 0) { erros[nome] = `${rotulo[0].toUpperCase()}${rotulo.slice(1)} não pode ser negativ${nome === 'precoCombustivel' || nome === 'margem' ? 'o' : 'a'}.`.replace('negativoa', 'negativa'); continue; }
    if ((nome === 'consumo' || nome === 'distancia' || nome === 'precoCombustivel') && n === 0) { erros[nome] = nome === 'consumo' ? 'O consumo precisa ser maior que zero (km por litro).' : nome === 'distancia' ? 'A distância precisa ser maior que zero.' : 'O preço do combustível precisa ser maior que zero.'; continue; }
    if (n > LIMITE[nome]) { erros[nome] = 'Esse valor parece alto demais. Confira.'; continue; }
    v[nome] = n;
  }
  for (const nome of EXTRAS) {
    const n = lerNumero(campos?.[nome]);
    if (n === null) { v[nome] = 0; continue; }
    if (Number.isNaN(n)) { erros[nome] = 'Digite só números, em reais.'; continue; }
    if (n < 0) { erros[nome] = 'O valor não pode ser negativo.'; continue; }
    if (n > LIMITE.extra) { erros[nome] = 'Esse valor parece alto demais. Confira.'; continue; }
    v[nome] = n;
  }
  const completo = !faltando.length && !Object.keys(erros).length;
  if (!completo) return { pronto: false, erros, faltando };

  const litros = v.distancia / v.consumo;
  const combustivel = cent(litros * v.precoCombustivel);
  const manutencao = cent(v.manutencao); const pneus = cent(v.pneus); const pedagios = cent(v.pedagios); const outros = cent(v.outros);
  const custoTotal = cent(combustivel + manutencao + pneus + pedagios + outros);
  const lucro = cent((custoTotal * v.margem) / 100);
  const frete = cent(custoTotal + lucro);
  // Demonstração do lucro real: o frete cobrado menos TODOS os custos.
  const lucroEstimado = cent(frete - combustivel - manutencao - pneus - pedagios - outros);
  return {
    pronto: true, erros: {}, faltando: [],
    distanciaKm: v.distancia, litros, precoLitro: v.precoCombustivel, consumo: v.consumo, margem: v.margem,
    custos: { combustivel, manutencao, pneus, pedagios, outros }, custoTotal, lucro, frete, lucroEstimado,
    custoPorKm: cent(custoTotal / v.distancia), fretePorKm: cent(frete / v.distancia),
  };
}
