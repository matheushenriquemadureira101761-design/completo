// Faz todo `import { Text } from 'react-native'` do app usar o Text com tamanho de letra ajustável (src/shim/react-native.js).
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const shim = path.join(__dirname, 'src', 'shim', 'react-native.js');
const letras = path.join(__dirname, 'src', 'servicos', 'letras.js');
const padrao = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexto, nome, plataforma) => {
  const origem = contexto.originModulePath;
  const daqui = origem.startsWith(path.join(__dirname, 'src')) && origem !== shim && origem !== letras;
  if (nome === 'react-native' && daqui) return { type: 'sourceFile', filePath: shim };
  return (padrao ?? contexto.resolveRequest)(contexto, nome, plataforma);
};
module.exports = config;
