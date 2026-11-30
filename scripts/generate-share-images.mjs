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

 // PNG email assets: remote SVG is not consistently supported by Gmail.
import {mkdir} from "node:fs/promises";
await mkdir(out("public/email"),{recursive:true});
await sharp(await readFile(out("public/brand/pitou-simbolo.svg")),{density:144})
  .trim().resize({width:128,height:128,fit:"contain",background:"#11141b"}).flatten({background:"#11141b"}).png().toFile(out("public/email/p-symbol-v1.png"));
const courier=await sharp(await readFile(out("public/art/entregador-joinha.svg")),{density:144}).trim().resize({width:325,height:345,fit:"inside"}).png().toBuffer({resolveWithObject:true});
const backdrop=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420"><path d="M35 391 Q10 260 101 154 Q188 75 328 117 Q422 173 392 391Z" fill="#25331b"/><rect x="20" y="75" width="100" height="84" rx="15" fill="#c3ea5c"/><path d="M42 75V58a28 28 0 0 1 56 0v17" fill="none" stroke="#c3ea5c" stroke-width="15"/><circle cx="70" cy="111" r="10" fill="#11141b"/><path d="M70 117v17" stroke="#11141b" stroke-width="9" stroke-linecap="round"/></svg>');
await sharp(backdrop).composite([{input:courier.data,left:420-courier.info.width-12,top:420-courier.info.height-10}]).flatten({background:"#11141b"}).png().toFile(out("public/email/reset-art-v1.png"));
const icon=(body)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">'+body+'</svg>');
await sharp(icon('<g stroke="#f3f5fa" stroke-width="4.5" fill="none"><rect x="10" y="10" width="44" height="44" rx="13"/><circle cx="32" cy="32" r="11"/></g><circle cx="45" cy="19" r="3" fill="#f3f5fa"/>')).flatten({background:"#11141b"}).png().toFile(out("public/email/instagram-v1.png"));
await sharp(icon('<g stroke="#c3ea5c" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="25"/><path d="M32 16v17l12 7"/></g>')).flatten({background:"#1a1e25"}).png().toFile(out("public/email/clock-v1.png"));
console.log("Generated password reset e-mail PNG assets.");
