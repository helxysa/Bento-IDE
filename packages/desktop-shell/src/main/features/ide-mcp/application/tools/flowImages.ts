import { promises as fs } from 'node:fs';
import { type FlowImage } from '@bento/core-domain';

const MAX_IMAGE_BYTES = 5_000_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Largura e altura do JPEG: o primeiro marcador SOF (C0..CF, menos C4, C8 e CC). */
function jpegSize(data: Buffer): { width: number; height: number } | null {
  let at = 2;
  while (at + 9 < data.length && data[at] === 0xff) {
    const marker = data[at + 1] ?? 0;
    const length = data.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  return null;
}

/** Tipo e tamanho pelo conteúdo (nunca pela extensão); só PNG e JPEG. */
export function describeImage(data: Buffer): Omit<FlowImage, 'dataUrl'> | null {
  if (data.length > 24 && data.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { mimeType: 'image/png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) {
    const size = jpegSize(data);
    return size ? { mimeType: 'image/jpeg', ...size } : null;
  }
  return null;
}

/** Print de um passo do fluxo (PNG ou JPEG, até 5 MB) como data URL para o Quadro. */
export async function readFlowImage(absolutePath: string): Promise<FlowImage> {
  const stat = await fs.stat(absolutePath).catch(() => null);
  if (!stat?.isFile()) {
    throw new Error(`Imagem não encontrada: ${absolutePath}`);
  }
  if (stat.size > MAX_IMAGE_BYTES) {
    throw new Error('Imagem grande demais para o Quadro (limite de 5 MB).');
  }
  const data = await fs.readFile(absolutePath);
  const kind = describeImage(data);
  if (!kind) {
    throw new Error('O print do passo precisa ser PNG ou JPEG.');
  }
  return { ...kind, dataUrl: `data:${kind.mimeType};base64,${data.toString('base64')}` };
}
