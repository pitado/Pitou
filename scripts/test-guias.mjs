// Confere o conteúdo dos "Guias para estabelecimentos" antes de publicar:
// slugs, títulos e descrições no tamanho certo, links internos válidos, imagens existentes,
// guias relacionados, conteúdo mínimo e ausência de repetição exagerada da palavra-chave.
// Uso: npm run test:guias
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith(".") && !/\\.\\w+$/.test(s)) return next(s + ".ts", c); throw e; } }`));
const { guias, palavras, textoDoGuia, categorias } = await import("../lib/guias/index.ts");

let falhas = 0;
const check = (cond, msg) => { if (!cond) { falhas++; console.error("FALHA", msg); } };

/** Lê largura e altura de um .webp (VP8, VP8L ou VP8X) ou .png. */
function dimensoes(caminho) {
  const b = readFileSync(caminho);
  if (b.toString("ascii", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
  const tipo = b.toString("ascii", 12, 16);
  if (tipo === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (tipo === "VP8L") { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  if (tipo === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error("formato desconhecido: " + caminho);
}

const slugs = new Set();
const rotasValidas = new Set(["/", "/demo", "/entrar", "/guias"]);
for (const g of guias) rotasValidas.add(`/guias/${g.slug}`);

for (const g of guias) {
  const id = g.slug;
  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id), `${id}: slug deve ter só letras minúsculas, números e hífens`);
  check(!slugs.has(id), `${id}: slug repetido`);
  slugs.add(id);
  check(categorias.includes(g.categoria), `${id}: categoria desconhecida`);

  // Título e descrição no tamanho que o Google costuma mostrar inteiro.
  const tituloCompleto = `${g.tituloSeo} · Pitou`;
  check(tituloCompleto.length <= 62, `${id}: título SEO com ${tituloCompleto.length} caracteres (máx. 62 com " · Pitou")`);
  check(g.descricao.length >= 110 && g.descricao.length <= 160, `${id}: descrição com ${g.descricao.length} caracteres (110 a 160)`);
  check(/^\d{4}-\d{2}-\d{2}$/.test(g.publicadoEm) && /^\d{4}-\d{2}-\d{2}$/.test(g.atualizadoEm) && g.atualizadoEm >= g.publicadoEm, `${id}: datas inválidas`);

  // Conteúdo aprofundado, com resposta curta no início e perguntas frequentes.
  const n = palavras(g);
  check(n >= 900, `${id}: só ${n} palavras (mínimo 900)`);
  check(g.pontos.length >= 3, `${id}: "Em poucas palavras" precisa de pelo menos 3 pontos`);
  check(g.perguntas.length >= 3, `${id}: precisa de pelo menos 3 perguntas frequentes`);

  // Seções com âncoras únicas.
  const ids = g.secoes.map(s => s.id);
  check(new Set(ids).size === ids.length, `${id}: âncoras de seção repetidas`);
  check(!ids.includes("perguntas"), `${id}: a âncora "perguntas" é reservada`);

  // O Pitou aparece como solução, sem virar propaganda: entre 1 e 2 quadros por guia.
  const quadros = g.secoes.flatMap(s => s.blocos).filter(b => b.t === "pitou").length;
  check(quadros >= 1 && quadros <= 2, `${id}: ${quadros} quadros do Pitou (use 1 ou 2)`);

  // Links internos: precisam existir, e cada guia aponta para pelo menos dois outros.
  const texto = JSON.stringify(g);
  const links = [...texto.matchAll(/\]\((\/[^)\s]*)\)/g)].map(m => m[1]);
  for (const href of links) check(rotasValidas.has(href.split("#")[0] || "/"), `${id}: link interno quebrado ${href}`);
  const outrosGuias = new Set(links.filter(h => h.startsWith("/guias/") && h !== `/guias/${id}`));
  check(outrosGuias.size >= 2, `${id}: só ${outrosGuias.size} links para outros guias no texto (mínimo 2)`);

  // Relacionados existem e não apontam para o próprio guia.
  check(g.relacionados.length >= 2, `${id}: precisa de pelo menos 2 relacionados`);
  for (const r of g.relacionados) check(r !== id && guias.some(x => x.slug === r), `${id}: relacionado inválido ${r}`);

  // Imagens: arquivo existe e as dimensões declaradas batem (evita mudança de layout ao carregar).
  const figuras = [g.capa, ...g.secoes.flatMap(s => s.blocos).filter(b => b.t === "figura").map(b => b.figura)];
  for (const f of figuras) {
    const arq = "public" + f.src;
    if (!existsSync(arq)) { check(false, `${id}: imagem não encontrada ${f.src}`); continue; }
    const [w, h] = dimensoes(arq);
    check(w === f.largura && h === f.altura, `${id}: ${f.src} tem ${w}x${h}, declarado ${f.largura}x${f.altura}`);
    check(f.alt.length >= 20, `${id}: texto alternativo curto em ${f.src}`);
  }
  const og = `public/img/guias/og/${id}.png`;
  check(existsSync(og) && dimensoes(og).join("x") === "1200x630", `${id}: imagem de compartilhamento ${og} ausente ou fora de 1200x630`);

  // Sem excesso de palavra-chave: a expressão exata aparece no máximo 4 vezes.
  const corrido = textoDoGuia(g).toLowerCase();
  const ocorrencias = corrido.split(g.palavraChave.toLowerCase()).length - 1;
  check(ocorrencias <= 4, `${id}: "${g.palavraChave}" aparece ${ocorrencias} vezes (máx. 4)`);
  console.log(`ok  ${id}  ${n} palavras, ${links.length} links internos, ${figuras.length} imagens`);
}

// Títulos e descrições não podem se repetir entre guias.
for (const campo of ["titulo", "tituloSeo", "descricao", "palavraChave"]) {
  const valores = guias.map(g => g[campo]);
  check(new Set(valores).size === valores.length, `${campo} repetido entre guias`);
}
check(existsSync("public/img/guias/og/guias.png"), "imagem de compartilhamento do índice ausente");

assert.equal(falhas, 0, `${falhas} problema(s) nos guias`);
console.log(`\n${guias.length} guias conferidos, nenhum problema.`);
