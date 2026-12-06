// Lê o app.json e acrescenta a chave do Google Maps (só o Android precisa de chave para o mapa; o iPhone usa o mapa da Apple).
// Defina GOOGLE_MAPS_API_KEY no ambiente de build (EAS: "eas secret:create"). Nunca coloque a chave dentro do código.
module.exports = ({ config }) => ({
  ...config,
  // Versão web servida pelo próprio servidor em /app (só definido ao gerar a versão web; no celular não existe).
  experiments: { ...(config.experiments ?? {}), ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
  android: { ...config.android, config: { ...(config.android?.config ?? {}), googleMaps: { apiKey: process.env.GOOGLE_MAPS_API_KEY || '' } } },
  ios: { ...config.ios, config: { ...(config.ios?.config ?? {}), googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || undefined } },
});
