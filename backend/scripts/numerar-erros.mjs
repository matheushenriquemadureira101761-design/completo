// Dá um NÚMERO fixo para cada tipo de erro do servidor (arquivo src/conteudo/codigos-de-erro.json).
// Uso: npm run erros   (rode depois de criar um erro novo no código; números antigos nunca mudam, os novos entram no fim)
// A pessoa vê "Erro 1042" na tela e manda para a equipe; o painel mostra o mesmo número.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = new URL('../src/', import.meta.url);
const ARQUIVO = new URL('../src/conteudo/codigos-de-erro.json', import.meta.url);

function arquivos(pasta) {
  const lista = [];
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) { if (nome !== 'node_modules') lista.push(...arquivos(caminho)); } else if (nome.endsWith('.js')) lista.push(caminho);
  }
  return lista;
}

export function codigosUsados() {
  const achados = new Set(['erro_interno', 'json_invalido', 'nao_encontrado', 'limite']);
  for (const f of arquivos(RAIZ.pathname.replace(/^\/([A-Za-z]:)/, '$1').replaceAll('%20', ' '))) {
    const texto = readFileSync(f, 'utf8');
    for (const m of texto.matchAll(/ErroApp\(\s*\d{3}\s*,[\s\S]*?,\s*'([a-z][a-z0-9_]*)'\s*[,)]/g)) achados.add(m[1]);
    for (const m of texto.matchAll(/codigo:\s*'([a-z][a-z0-9_]*)'/g)) achados.add(m[1]);
  }
  return [...achados].sort();
}

if (process.argv[1] && process.argv[1].endsWith('numerar-erros.mjs')) {
  const caminho = ARQUIVO.pathname.replace(/^\/([A-Za-z]:)/, '$1').replaceAll('%20', ' ');
  const atual = existsSync(caminho) ? JSON.parse(readFileSync(caminho, 'utf8')) : {};
  let proximo = Math.max(1000, ...Object.values(atual)) + 1;
  let novos = 0;
  for (const c of codigosUsados()) if (!(c in atual)) { atual[c] = proximo++; novos++; }
  writeFileSync(caminho, JSON.stringify(atual, null, 1));
  console.log(`${Object.keys(atual).length} erros numerados (${novos} novos).`);
}
