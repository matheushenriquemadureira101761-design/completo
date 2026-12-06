// Confere uma imagem recebida em base64 (tamanho e tipo de verdade, não só a extensão). Função pura.
import { ErroApp } from './erros.js';

export const LIMITE_FOTO_BYTES = 3 * 1024 * 1024;

export function lerImagem(base64) {
  const limpo = String(base64 ?? '').replace(/^data:image\/[a-z]+;base64,/, '');
  const buf = Buffer.from(limpo, 'base64');
  if (buf.length < 100) throw new ErroApp(400, 'Foto vazia ou inválida.', 'foto_invalida');
  if (buf.length > LIMITE_FOTO_BYTES) throw new ErroApp(400, 'Foto grande demais (máximo 3 MB).', 'foto_grande');
  let ext = null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ext = 'jpg';
  else if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) ext = 'png';
  else if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') ext = 'webp';
  if (!ext) throw new ErroApp(400, 'Envie uma foto em JPG, PNG ou WEBP.', 'foto_formato');
  return { buf, ext };
}
