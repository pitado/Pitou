// Generates static PNG link previews from the existing Pitou brand illustrations.
// No external image requests; sharp is installed by Next.js and locked in package-lock.json.
import sharp from "sharp";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const root=fileURLToPath(new URL("..",import.meta.url));
const out=(p)=>resolve(root,p);
const W=1200,H=630;
const logo=await sharp(await readFile(out("public/brand/pitou-logo-horizontal.svg")), {density:100})
  .trim().resize({width:212,height:84,fit:"inside"}).png().toBuffer();
const designs=[
  {file:"og-pitou-v2.png",art:"entregador-joinha.svg",lines:["Suas entregas","sob controle,","do pedido à porta."],desc:["Gestão de entregas, rastreio em","tempo real e cashback."],tag:"pitou.com.br"},
  {file:"og-acompanhar-v2.png",art:"entregador-moto.webp",lines:["Acompanhe","sua entrega","em tempo real."],desc:["Veja o trajeto do seu pedido,","sem baixar aplicativo."],tag:"pitou.com.br"}
];
for(const d of designs){
  // Render vector art at sufficient resolution; preserve the original artwork and its colours.
  const artwork=await sharp(await readFile(out("public/art/"+d.art)),{density:144})
    .trim().resize({width:430,height:470,fit:"inside"}).png().toBuffer({resolveWithObject:true});
  const text=d.lines.map((line,i)=>'<text x="64" y="'+(220+i*67)+'" fill="'+(i===1?"#C3EA5C":"#F3F5FA")+'" font-size="56" font-weight="700">'+line+'</text>').join("");
  const desc=d.desc.map((line,i)=>'<text x="66" y="'+(459+i*36)+'" fill="#C7CEDF" font-size="27" font-weight="400">'+line+'</text>').join("");
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><rect width="1200" height="630" fill="#080A10"/><rect x="724" y="36" width="440" height="558" rx="48" fill="#C3EA5C"/><g fill="none" stroke="#0B1208" stroke-opacity=".10" stroke-width="2"><circle cx="944" cy="315" r="130"/><circle cx="944" cy="315" r="208"/></g><g font-family="DejaVu Sans, sans-serif">'+text+desc+'<text x="66" y="564" font-size="25" font-weight="700" fill="#C3EA5C">'+d.tag+'</text></g></svg>';
  await sharp(Buffer.from(svg)).composite([
    {input:logo,left:64,top:52},
    {input:artwork.data,left:724+Math.round((440-artwork.info.width)/2),top:36+Math.round((558-artwork.info.height)/2)}
  ]).flatten({background:"#080A10"}).png({compressionLevel:9}).toFile(out("public/"+d.file));
  console.log("Generated "+d.file+" from "+d.art);
}
