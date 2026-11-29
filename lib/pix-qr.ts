import QRCode from "qrcode";
import jsQR from "jsqr";

export type PixMatrix = { size: number; data: Uint8Array; branded: boolean };
const QUIET = 4;

// P desenhado como uma rota, em pixels da própria matriz (não uma imagem sobreposta).
const P = [
  "000000000000000",
  "011111111110000",
  "011111111111100",
  "000000000001110",
  "000000000000110",
  "000000000000110",
  "000011111111110",
  "000111111111100",
  "001110000000000",
  "001100000000000",
  "001100000000000",
  "001100000000000",
  "001100000000000",
  "000000000000000",
  "000000000000000",
];

export function decodeMatrix(matrix: PixMatrix, scale = 6): string | null {
  const width = (matrix.size + QUIET * 2) * scale;
  const pixels = new Uint8ClampedArray(width * width * 4);
  pixels.fill(255);
  for (let y = 0; y < matrix.size; y++) for (let x = 0; x < matrix.size; x++) {
    if (!matrix.data[y * matrix.size + x]) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = (((y + QUIET) * scale + dy) * width + (x + QUIET) * scale + dx) * 4;
      pixels[i] = pixels[i+1] = pixels[i+2] = 8;
    }
  }
  return jsQR(pixels, width, width, { inversionAttempts: "dontInvert" })?.data ?? null;
}

/** A versão personalizada só é devolvida se decodificar exatamente o Pix original.
 * Marcadores, alinhamento, formato e temporização nunca são modificados.
 * Se não houver margem de segurança, mantém a matriz original ou a imagem do provedor.
 */
export function makePixMatrix(payload: string): PixMatrix | null {
  if (!payload || payload.length > 1024) return null;
  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: "H" });
    const m = qr.modules, size = m.size;
    const original: PixMatrix = { size, data: Uint8Array.from(m.data), branded: false };
    if (decodeMatrix(original) !== payload) return null;
    for (const fraction of [.25, .21, .17]) {
      let side = Math.min(19, Math.floor(size * fraction));
      if (side % 2 === 0) side--;
      if (side < 9) continue;
      const start = Math.floor((size - side) / 2);
      const data = original.data.slice();
      let changed = 0, reserved = 0;
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const row = start + y, col = start + x;
        const wanted = Number(P[Math.floor(y * P.length / side)][Math.floor(x * P[0].length / side)]);
        const i = row * size + col;
        if (m.isReserved(row, col)) { if (data[i] !== wanted) reserved++; continue; }
        if (data[i] !== wanted) { data[i] = wanted; changed++; }
      }
      if (reserved > side || changed > size * size * .035) continue;
      const branded: PixMatrix = { size, data, branded: true };
      if (decodeMatrix(branded, 4) === payload && decodeMatrix(branded, 7) === payload) return branded;
    }
    return original;
  } catch { return null; }
}

export function matrixPath(matrix: PixMatrix) {
  const paths: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    for (let col = 0; col < matrix.size; col++) {
      if (!matrix.data[row * matrix.size + col]) continue;
      const start = col;
      while (col+1 < matrix.size && matrix.data[row * matrix.size + col+1]) col++;
      const width = col-start+1;
      paths.push(`M${start+QUIET} ${row+QUIET}h${width}v1h-${width}z`);
    }
  }
  return paths.join("");
}
