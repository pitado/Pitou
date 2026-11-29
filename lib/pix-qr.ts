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
    // A central alignment target can occupy the exact center. Find an unobstructed
    // area near it instead of erasing or drawing through any functional modules.
    const offsets = [0, -2, 2, -4, 4, -6, 6, -8, 8, -10, 10];
    for (const side of [13, 11, 9, 7]) {
      if (side > size * .29) continue;
      const center = Math.floor((size - side) / 2);
      const candidates: {row:number;col:number;distance:number;data:Uint8Array;changed:number}[] = [];
      for (const dy of offsets) for (const dx of offsets) {
        const row = center + dy, col = center + dx;
        if (row < 9 || col < 9 || row + side > size - 8 || col + side > size - 8) continue;
        let reserved = false, changed = 0;
        const data = original.data.slice();
        for (let y = 0; y < side && !reserved; y++) for (let x = 0; x < side; x++) {
          if (m.isReserved(row+y,col+x)) { reserved = true; break; }
          const wanted = Number(P[Math.floor((y+.5)*P.length/side)][Math.floor((x+.5)*P[0].length/side)]);
          const i = (row+y)*size+col+x;
          if (data[i] !== wanted) { data[i]=wanted; changed++; }
        }
        if (!reserved && changed <= size*size*.035) candidates.push({row,col,distance:dx*dx+dy*dy,data,changed});
      }
      candidates.sort((a,b)=>a.distance-b.distance || a.changed-b.changed);
      for (const c of candidates.slice(0,12)) {
        const branded: PixMatrix = {size,data:c.data,branded:true};
        if (decodeMatrix(branded,4) === payload && decodeMatrix(branded,7) === payload) return branded;
      }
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
