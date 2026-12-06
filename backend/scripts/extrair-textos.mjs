// Lista os textos que o app mostra, para a aba "Textos" do painel poder buscar e trocar.
// Uso: npm run textos   (lê ../app/src e grava src/conteudo/textos-do-app.json). Rode de novo quando o app ganhar telas ou frases novas.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizApp = path.resolve(aqui, '../../app/src');
const saida = path.resolve(aqui, '../src/conteudo/textos-do-app.json');
const IGNORAR = ['conteudo/termos.js']; // os Termos têm versão e aceite; não se trocam por aqui

function arquivos(pasta) {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(path.join(pasta, e.name)) : e.name.endsWith('.js') ? [path.join(pasta, e.name)] : []));
}
const temLetras = (s) => /[A-Za-zÀ-ÿ]{2}/.test(s);
// Parece frase para a pessoa ler: tem espaço ou acento ou começa com maiúscula; não é caminho, nome técnico, cor ou classe.
function parece(s) {
  if (s.length < 3 || s.length > 400 || !temLetras(s)) return false;
  if (/^[#/.@]/.test(s) || /^https?:/.test(s) || /^[a-z0-9_.:/-]+$/.test(s)) return false;
  if (/^[A-Za-z0-9_]+$/.test(s) && !/^[A-ZÀ-Ý][a-zà-ÿ]+$/.test(s)) return false;
  if (/^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/.test(s) || s.includes('\\n')) return false; // desenho de ícone; texto com quebra de linha
  if (/\$\{|=>|function |return |import |^\s*$/.test(s)) return false;
  if (/[{}<>;]/.test(s) || /\b(px|rgba?|flex|center|row|column)\b/.test(s)) return false;
  return /\s/.test(s) || /[À-ÿ]/.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]+[.!?…]?$/.test(s);
}

const achados = new Map(); // texto -> Set(telas)
function guardar(t, tela) {
  const s = t.replace(/\s+/g, ' ').trim();
  if (!parece(s)) return;
  if (!achados.has(s)) achados.set(s, new Set());
  achados.get(s).add(tela);
}

for (const f of arquivos(raizApp)) {
  const rel = path.relative(raizApp, f).split(path.sep).join('/');
  if (IGNORAR.includes(rel)) continue;
  const src = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n').replace(/^import .*$/gm, '').replace(/\/\/.*$/gm, '');
  const tela = rel.replace(/^app\//, '').replace(/\.js$/, '').replace(/^componentes\//, 'componente: ').replace(/^servicos\//, 'serviço: ').replace(/^lib\//, 'cálculo: ');
  // 1) Texto solto entre tags JSX: >Texto<
  for (const m of src.matchAll(/>([^<>{}=;]*?[A-Za-zÀ-ÿ][^<>{}]*?)</g)) guardar(m[1], tela);
  // 2) Textos entre aspas ou crases (sem ${}): props, listas, objetos
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`$\\\n]*)`/g)) {
    guardar((m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'").replace(/\\"/g, '"'), tela);
  }
}

const lista = [...achados.entries()].map(([texto, telas]) => ({ texto, telas: [...telas].slice(0, 3) })).sort((a, b) => a.texto.localeCompare(b.texto, 'pt-BR'));
fs.writeFileSync(saida, JSON.stringify(lista) + '\n');
console.log(`${lista.length} textos gravados em ${path.relative(process.cwd(), saida)}`);
