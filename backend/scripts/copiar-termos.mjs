// Copia o texto dos Termos de Uso e da Política de Privacidade do app (app/src/conteudo/termos.js) para o servidor,
// que mostra as mesmas palavras nas páginas públicas /termos e /privacidade (as lojas exigem um endereço público).
// Rode depois de mudar o texto no app:  npm run legal   (dentro da pasta backend)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const origem = path.join(aqui, '..', '..', 'app', 'src', 'conteudo', 'termos.js');
const destino = path.join(aqui, '..', 'src', 'conteudo', 'termos.json');

const texto = fs.readFileSync(origem, 'utf8');
const ini = texto.indexOf('export const TERMOS =');
if (ini < 0) throw new Error('Não achei "export const TERMOS =" em app/src/conteudo/termos.js');
const corpo = texto.slice(ini + 'export const TERMOS ='.length).trim().replace(/;\s*$/, '');
const blocos = new Function(`return (${corpo});`)();
if (!Array.isArray(blocos) || !blocos.length) throw new Error('O texto dos termos veio vazio.');
fs.mkdirSync(path.dirname(destino), { recursive: true });
fs.writeFileSync(destino, `${JSON.stringify(blocos, null, 1)}\n`);
console.log(`Copiados ${blocos.length} blocos para ${path.relative(process.cwd(), destino)}`);
const faltando = blocos.filter((b) => /\[(i|I)nserir/.test(b.x)).length;
if (faltando) console.warn(`ATENÇÃO: ainda há ${faltando} trecho(s) com "[inserir ...]" para preencher antes de publicar.`);
