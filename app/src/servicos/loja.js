// Assinatura pela loja (Google Play / App Store) — plano Básico, R$ 44,90 por mês (o preço que vale é o cadastrado na loja).
//
// Compra de verdade: biblioteca expo-iap (precisa de versão de desenvolvimento ou da loja; não funciona no Expo Go).
// Ordem segura: a loja cobra → o servidor confere direto com a loja → só então a compra é finalizada no celular.
// Se algo falhar no meio, a compra fica pendente na loja e "Restaurar compra" termina o processo.
//
// Simulação: EXPO_PUBLIC_LOJA_SIMULADA=1, ou no Expo Go durante o desenvolvimento (servidor em MODO_TESTE).
import { Alert, Platform } from 'react-native';
import { api } from './api';

export const PRODUTO_ID = 'agrovinc_assinatura_mensal'; // Plano Básico
export const PRODUTO_PRO_ID = 'agrovinc_pro_mensal'; // Plano Pró
const produtoDoPlano = (plano) => (plano === 'pro' ? PRODUTO_PRO_ID : PRODUTO_ID);
const FORCAR_SIMULACAO = process.env.EXPO_PUBLIC_LOJA_SIMULADA === '1';

function bibliotecaDaLoja() {
  if (FORCAR_SIMULACAO) return null;
  try {
    // eslint-disable-next-line global-require
    return require('expo-iap');
  } catch {
    return null; // Expo Go: o módulo nativo não existe
  }
}

function janelaSimulada(plano) {
  return new Promise((resolve) => {
    Alert.alert(
      'Janela da loja (simulação)',
      `AGROVINC · ${plano === 'pro' ? 'Plano Pró' : 'Assinatura mensal'}\n${plano === 'pro' ? 'R$ 119,90' : 'R$ 44,90'}/mês\n\nRenova todo mês. Cancele quando quiser nas configurações da loja.`,
      [{ text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) }, { text: 'Assinar', onPress: () => resolve(true) }],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

const plataforma = () => (Platform.OS === 'ios' ? 'ios' : 'android');
// Android: purchaseToken. iPhone: transactionId (o servidor consulta a Apple com ele).
const tokenDaCompra = (c) => (Platform.OS === 'ios' ? (c.transactionId ?? c.id) : (c.purchaseToken ?? c.purchaseTokenAndroid));

async function confirmarEFinalizar(iap, compra) {
  const token = tokenDaCompra(compra);
  if (!token) throw new Error('A loja não devolveu os dados da compra. Toque em "Restaurar compra".');
  const r = await api('/assinatura/loja', { metodo: 'POST', corpo: { plataforma: plataforma(), tokenCompra: token } });
  await iap.finishTransaction({ purchase: compra, isConsumable: false });
  return r.situacao;
}

function esperarCompra(iap, request, produtoId) {
  return new Promise((resolve, reject) => {
    let terminou = false;
    let ok = null;
    let falha = null;
    const fim = (fn, valor) => { if (terminou) return; terminou = true; ok?.remove(); falha?.remove(); fn(valor); };
    ok = iap.purchaseUpdatedListener((compra) => { if (compra.productId === produtoId) fim(resolve, compra); });
    falha = iap.purchaseErrorListener((e) => {
      if (iap.isUserCancelledError(e)) fim(resolve, null);
      else fim(reject, new Error('A loja não concluiu a compra. Confira a forma de pagamento da sua conta e tente de novo.'));
    });
    iap.requestPurchase({ request, type: 'subs' }).catch((e) => {
      if (iap.isUserCancelledError(e)) fim(resolve, null);
      else fim(reject, new Error('Não conseguimos abrir a loja agora. Tente de novo em instantes.'));
    });
  });
}

/** Abre a compra. Devolve a nova situação, ou null se a pessoa cancelou. */
export async function assinarPelaLoja(plano = 'basico') {
  const produtoId = produtoDoPlano(plano);
  const iap = bibliotecaDaLoja();
  if (!iap) {
    if (!__DEV__ && !FORCAR_SIMULACAO) throw new Error('A assinatura pela loja não está disponível nesta versão do app.');
    if (!(await janelaSimulada(plano))) return null;
    const r = await api('/assinatura/loja', { metodo: 'POST', corpo: { plataforma: plataforma(), tokenCompra: `${plano === 'pro' ? 'teste_pro' : 'teste'}_${Date.now()}` } });
    return r.situacao;
  }
  await iap.initConnection();
  try {
    const produtos = await iap.fetchProducts({ skus: [produtoId], type: 'subs' });
    const produto = (produtos ?? []).find((p) => p.id === produtoId);
    if (!produto) throw new Error('A assinatura não está disponível na loja agora. Tente de novo mais tarde.');
    const request = Platform.OS === 'ios'
      ? { apple: { sku: produtoId } }
      : { google: { skus: [produtoId], subscriptionOffers: (produto.subscriptionOffers ?? []).filter((o) => o.offerTokenAndroid).slice(0, 1).map((o) => ({ sku: produtoId, offerToken: o.offerTokenAndroid })) } };
    const compra = await esperarCompra(iap, request, produtoId);
    if (!compra) return null;
    if (compra.purchaseState === 'pending') throw new Error('O pagamento ficou pendente na loja. Assim que for aprovado, toque em "Restaurar compra".');
    return await confirmarEFinalizar(iap, compra);
  } finally {
    iap.endConnection().catch(() => {});
  }
}

/** Exigência da Apple: recuperar a assinatura (celular novo, app reinstalado ou compra que ficou pela metade). */
export async function restaurarCompra() {
  const iap = bibliotecaDaLoja();
  if (!iap) throw new Error('Restaurar compra funciona só no app instalado pela loja.');
  await iap.initConnection();
  try {
    await iap.restorePurchases().catch(() => {});
    const compras = (await iap.getAvailablePurchases()) ?? [];
    // Restaura a compra mais recente de cada plano (Básico e Pró).
    let situacao = null;
    for (const produto of [PRODUTO_ID, PRODUTO_PRO_ID]) {
      const ultima = compras.filter((c) => c.productId === produto && c.purchaseState !== 'pending')
        .sort((a, b) => (b.transactionDate ?? 0) - (a.transactionDate ?? 0))[0];
      if (ultima) situacao = await confirmarEFinalizar(iap, ultima);
    }
    return situacao;
  } finally {
    iap.endConnection().catch(() => {});
  }
}
