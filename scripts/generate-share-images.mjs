// Generates a single official PNG share card for the site, demo and live delivery links.
// Reuses the original Pitou symbol, artwork and the exact local production fonts.
import sharp from "sharp";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const root=fileURLToPath(new URL("..",import.meta.url));
const out=p=>resolve(root,p);
const W=1200,H=630;
const logo=await sharp(await readFile(out("public/brand/pitou-simbolo.svg")),{density:100})
  .trim().resize({width:80,height:80,fit:"inside"}).png().toBuffer();
const art=await sharp(await readFile(out("public/art/entregador-joinha.svg")),{density:144})
  .trim().resize({width:394,height:520,fit:"inside"}).png().toBuffer({resolveWithObject:true});
const layers=[{input:logo,left:64,top:52},{input:art.data,left:768+Math.round((394-art.info.width)/2),top:55+Math.round((520-art.info.height)/2)}];
// Pango renders the actual brand fonts using their font files, not a generic SVG fallback.
async function line(value, family, file, size, color, x, y, maxWidth){
  for(let px=size;px>=18;px--){
    const rendered=await sharp({text:{text:'<span foreground="'+color+'">'+value+'</span>',font:family+" "+px,fontfile:out("app/fonts/"+file),dpi:72,rgba:true}}).png().toBuffer({resolveWithObject:true});
    if(rendered.info.width<=maxWidth){
      layers.push({input:rendered.data,left:x,top:y});
      return;
    }
  }
  throw new Error("Share-card text does not fit: "+value);
}
for(const [i,value] of ["Suas entregas","sob controle,","do pedido à porta."].entries()){
  await line(value,"Sora Bold","Sora_700Bold.woff2",62,i===1?"#C3EA5C":"#F3F5FA",64,166+i*73,690);
}
await line("Gestão de entregas, rastreio em","Figtree","Figtree_400Regular.woff2",30,"#C7CEDF",65,413,675);
await line("tempo real e cashback.","Figtree","Figtree_400Regular.woff2",30,"#C7CEDF",65,449,675);
await line("pitou.com.br","Figtree Bold","Figtree_700Bold.woff2",29,"#C3EA5C",65,548,675);
await sharp({create:{width:W,height:H,channels:3,background:"#080A10"}})
  .composite(layers).png({compressionLevel:9}).toFile(out("public/og-pitou-v3.png"));
console.log("Generated og-pitou-v3.png with official Pitou symbol, original artwork and Sora/Figtree.");
