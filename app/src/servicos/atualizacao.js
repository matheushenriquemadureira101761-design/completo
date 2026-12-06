// Atualização "no ar" (OTA): quando a equipe publica uma versão nova do app (só o que é código e tela, sem mexer na loja),
// o app confere ao abrir, baixa e reinicia sozinho. Se a internet estiver ruim ou demorar, abre normal e a atualização
// entra na próxima vez (o expo-updates também baixa em segundo plano). Mudanças "de fábrica" (novo recurso do celular,
// permissão, ícone, nome) NÃO chegam assim: precisam de uma versão nova na loja.
import * as Updates from 'expo-updates';

let jaConferiu = false;

/** Confere, baixa e aplica a atualização, esperando no máximo `limiteMs`. Devolve true se reiniciou o app. */
export async function aplicarAtualizacaoSeHouver(limiteMs = 5000) {
  if (jaConferiu || __DEV__ || !Updates.isEnabled) return false; // só uma vez por abertura; fora do app publicado não existe
  jaConferiu = true;
  try {
    const baixou = await Promise.race([
      (async () => {
        const r = await Updates.checkForUpdateAsync();
        if (!r.isAvailable) return false;
        await Updates.fetchUpdateAsync();
        return true;
      })(),
      new Promise((ok) => setTimeout(() => ok(false), limiteMs)),
    ]);
    if (baixou) { await Updates.reloadAsync(); return true; }
  } catch { /* sem internet ou erro: o app abre normal com a versão que já tem */ }
  return false;
}
