import assert from "node:assert/strict";
import QRCode from "qrcode";
import { makePixMatrix, decodeMatrix } from "../lib/pix-qr.ts";
// Dados fictícios, sem chave Pix real e sem acesso à rede.
const payloads = [
  "00020101021226860014br.gov.bcb.pix2564example.invalid/pix/"+"a".repeat(36)+"5204000053039865406199.005802BR5910PITOU TEST6008MARINGA62070503***6304ABCD",
  "00020126580014br.gov.bcb.pix0136"+"01234567-89ab-cdef-0123-456789abcdef"+"5204000053039865406248.905802BR5910PITOU TEST6008MARINGA6304ABCD",
  "00020101021226900014br.gov.bcb.pix2568example.invalid/pix/"+"Z9".repeat(25)+"5204000053039865802BR6304ABCD",
];
let branded=0;
for(const payload of payloads){
  const result=makePixMatrix(payload);
  assert.ok(result,"matriz disponível");
  assert.equal(decodeMatrix(result,4),payload);
  assert.equal(decodeMatrix(result,7),payload);
  const original=QRCode.create(payload,{errorCorrectionLevel:"H"}).modules;
  assert.equal(result.size,original.size);
  for(let y=0;y<result.size;y++) for(let x=0;x<result.size;x++) if(original.isReserved(y,x))
    assert.equal(result.data[y*result.size+x],original.data[y*result.size+x],"estrutura QR preservada");
  if(result.branded)branded++;
}
assert.ok(branded>0,"ao menos um exemplo tem o P integrado");
assert.equal(makePixMatrix(""),null);
console.log("Pix QR: "+payloads.length+" matrizes verificadas; "+branded+" personalizadas.");
