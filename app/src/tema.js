// Sistema visual AGROVINC — "Floresta Premium": verde-floresta profundo, dourado discreto, fundo areia,
// títulos em serifa (Fraunces) e texto em Inter. Os nomes dos tokens são os de sempre, para o app inteiro mudar junto.
//
// A equipe pode trocar paleta, letra e modelo da tela inicial pelo painel (aba "Aparência do app"). O app busca a escolha ao abrir
// (ver ../index.js) e chama aplicarAparencia() ANTES de qualquer tela carregar, então estes objetos já nascem com a escolha.
// Por isso eles são mutáveis. Sem escolha (ou sem internet na primeira vez), valem os valores de fábrica abaixo.
export const cor = {
  fundo: '#F5F3EC',        // areia clara
  folha: '#FFFFFF',
  campo: '#FFFFFF',
  borda: '#E6E2D6',
  dourado: '#0F3D2E',      // token legado: é a cor de AÇÃO (verde-floresta). O dourado de verdade é "ouro".
  texto: '#17271F',
  textoSuave: '#4C5B53',
  textoApagado: '#7B857E',
  ok: '#1F7A4F',
  erro: '#B5473C',
  aviso: '#F3F1E8',
  desligado: '#DCE3DD',
  desligadoTexto: '#87938A',
  verdeClaro: '#E4ECE5',
  verde: '#1B5A44',
  branco: '#FFFFFF',
  ouro: '#C9A44C',         // dourado discreto: selos, destaques e o botão principal sobre fundo escuro
  ouroClaro: '#F4ECD3',
  ouroEscuro: '#6B5513',
  verdeEscuro: '#0B2E22',
  verdeMedio: '#1B5A44',
};
const CORES_DE_FABRICA = { ...cor };

/** Sombras suaves (iOS usa shadow*, Android usa elevation). */
export const sombra = {
  suave: { shadowColor: '#0F3D2E', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  forte: { shadowColor: '#0F3D2E', shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  botao: { shadowColor: '#0F3D2E', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
};

// Os conjuntos de letras precisam estar dentro do app (ver useFonts em app/_layout.js). O painel só escolhe o nome.
export const CONJUNTOS_DE_LETRA = {
  classica: { titulo: 'Fraunces_600SemiBold', tituloForte: 'Fraunces_700Bold', normal: 'Inter_400Regular', media: 'Inter_500Medium', forte: 'Inter_700Bold' },
  moderna: { titulo: 'Archivo_600SemiBold', tituloForte: 'Archivo_700Bold', normal: 'WorkSans_400Regular', media: 'WorkSans_500Medium', forte: 'WorkSans_700Bold' },
  limpa: { titulo: 'Inter_700Bold', tituloForte: 'Inter_700Bold', normal: 'Inter_400Regular', media: 'Inter_500Medium', forte: 'Inter_700Bold' },
  suave: { titulo: 'WorkSans_600SemiBold', tituloForte: 'WorkSans_700Bold', normal: 'Inter_400Regular', media: 'Inter_500Medium', forte: 'Inter_700Bold' },
};
export const fonte = { ...CONJUNTOS_DE_LETRA.classica };

export const raio = { campo: 14, cartao: 20, botao: 14 };

/** Modelo da tela inicial escolhido pela equipe: 'cartoes' (padrão), 'lista' ou 'blocos'. */
export const modelo = { grade: 'cartoes' };

const HEX = /^#[0-9A-Fa-f]{6}$/;
/** Aplica a escolha da equipe. Ignora o que não conhece e nunca deixa o app sem cor ou sem letra. */
export function aplicarAparencia(ap) {
  if (!ap || typeof ap !== 'object') return;
  for (const k of Object.keys(CORES_DE_FABRICA)) cor[k] = HEX.test(ap.cores?.[k] ?? '') ? ap.cores[k] : CORES_DE_FABRICA[k];
  Object.assign(fonte, CONJUNTOS_DE_LETRA[ap.fonte] ?? CONJUNTOS_DE_LETRA.classica);
  modelo.grade = ['cartoes', 'lista', 'blocos'].includes(ap.grade) ? ap.grade : 'cartoes';
  for (const s of Object.values(sombra)) s.shadowColor = cor.dourado;
}
