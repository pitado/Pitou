// Confere o HTML que os buscadores recebem nas páginas públicas e nos guias.
// Rode com o site no ar (local ou produção):
//   npm run build && npm start   (em outro terminal)
//   TEST_BASE_URL=http://localhost:3000 npm run test:seo
// Sem TEST_BASE_URL, usa http://localhost:3000.
import assert from "node:assert/strict";
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith(".") && !/\\.\\w+$/.test(s)) return next(s + ".ts", c); throw e; } }`));
const { guias } = await import("../lib/guias/index.ts");

const base = (process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const site = "https://pitou.com.br";
let passou = 0, falhou = 0;

async function get(path) {
  const res = await fetch(base + path, { redirect: "manual" });
  return { status: res.status, headers: res.headers, body: await res.text() };
}
async function check(nome, fn) {
  try { await fn(); passou++; console.log("PASS", nome); }
  catch (e) { falhou++; console.error("FAIL", nome, "→", e.message); }
}
const decode = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const meta = (html, attr, name) => {
  const tag = html.match(new RegExp(`<meta[^>]*${attr}="${name}"[^>]*>`, "i"))?.[0];
  return tag ? decode(tag.match(/content="([^"]*)"/i)?.[1] ?? "") : null;
};
const canonical = html => html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]*)"/i)?.[1] ?? null;
const title = html => decode(html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "");
const jsonLds = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const tipos = blocos => blocos.flatMap(b => b["@graph"] ?? [b]).map(n => n["@type"]);

async function paginaPublica(path, { tituloEsperado, descricao, tipoOg, schemas }) {
  const r = await get(path);
  assert.equal(r.status, 200, `status ${r.status}`);
  const h = r.body;
  assert.match(h, /<html[^>]*lang="pt-BR"/, "html sem lang pt-BR");
  if (tituloEsperado) assert.equal(title(h), tituloEsperado, "title");
  assert.equal(meta(h, "name", "description"), descricao, "meta description");
  assert.equal(canonical(h), site + path, "canonical");
  assert.ok(!/noindex/i.test(meta(h, "name", "robots") ?? ""), "página pública com noindex");
  assert.ok(!/noindex/i.test(r.headers.get("x-robots-tag") ?? ""), "cabeçalho X-Robots-Tag noindex");
  assert.equal(meta(h, "property", "og:type"), tipoOg, "og:type");
  assert.ok(meta(h, "property", "og:title"), "og:title");
  assert.ok(meta(h, "property", "og:description"), "og:description");
  const ogImg = meta(h, "property", "og:image");
  assert.ok(ogImg?.startsWith(site + "/"), "og:image absoluta");
  assert.equal(meta(h, "property", "og:url"), site + path, "og:url");
  assert.equal(meta(h, "name", "twitter:card"), "summary_large_image", "twitter:card");
  assert.equal((h.match(/<h1[\s>]/g) ?? []).length, 1, "deve ter exatamente um h1");
  const t = tipos(jsonLds(h));
  for (const s of schemas) assert.ok(t.includes(s), `JSON-LD sem ${s} (tem: ${t.join(", ")})`);
  // Todas as imagens da página carregam e têm texto alternativo.
  const imgs = [...h.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
  for (const img of imgs) {
    assert.match(img, /alt="/, "imagem sem alt: " + img.slice(0, 80));
    const src = decode(img.match(/src="([^"]*)"/)?.[1] ?? "");
    if (src.startsWith("/")) assert.equal((await fetch(base + src)).status, 200, "imagem não carrega: " + src);
  }
  const og = await fetch(base + new URL(ogImg).pathname);
  assert.equal(og.status, 200, "og:image não carrega");
  return h;
}

await check("prévia PNG do Pitou e do acompanhamento", async () => {
  for (const [path, file] of [["/", "og-pitou-v2.png"], ["/demo?view=customer&pedido=1042", "og-pitou-v2.png"], ["/acompanhar/invalid", "og-acompanhar-v2.png"]]) {
    const r = await get(path);
    assert.equal(r.status, 200);
    assert.equal(meta(r.body,"property","og:image"),site+"/"+file);
    const image = await fetch(base+"/"+file);
    assert.equal(image.status,200);
    assert.match(image.headers.get("content-type")||"",/image\/png/);
    const bytes = Buffer.from(await image.arrayBuffer());
    assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(bytes.readUInt32BE(16),1200);
    assert.equal(bytes.readUInt32BE(20),630);
  }
});

await check("índice /guias", async () => {
  const h = await paginaPublica("/guias", {
    tituloEsperado: "Guias para estabelecimentos: delivery e entregas · Pitou",
    descricao: "Guias práticos para restaurantes, lanchonetes e pizzarias: taxa de entrega, motoboys, delivery próprio ou iFood, cashback, cardápio digital e redução de custos.",
    tipoOg: "website", schemas: ["CollectionPage", "BreadcrumbList"],
  });
  for (const g of guias) assert.ok(h.includes(`href="/guias/${g.slug}"`), "sem link para " + g.slug);
});

for (const g of guias) {
  await check(`guia /guias/${g.slug}`, async () => {
    const h = await paginaPublica(`/guias/${g.slug}`, {
      tituloEsperado: `${g.tituloSeo} · Pitou`, descricao: g.descricao, tipoOg: "article",
      schemas: ["Article", "BreadcrumbList", "FAQPage"],
    });
    assert.ok(h.includes(g.titulo.replace(/&/g, "&amp;")), "conteúdo não renderizado no HTML (precisa estar no servidor)");
    assert.ok(h.includes('href="/demo"'), "sem chamada para a demonstração");
    assert.ok(h.includes('href="/guias"'), "sem link de volta para o índice");
    for (const r of g.relacionados) assert.ok(h.includes(`href="/guias/${r}"`), "sem link para relacionado " + r);
    assert.equal(meta(h, "property", "article:modified_time") !== null, true, "sem article:modified_time");
  });
}

await check("endereço de guia inexistente responde 404", async () => {
  assert.equal((await get("/guias/nao-existe")).status, 404);
});

await check("sitemap.xml inclui o índice e todos os guias", async () => {
  const r = await get("/sitemap.xml");
  assert.equal(r.status, 200);
  for (const p of ["/", "/demo", "/guias", ...guias.map(g => `/guias/${g.slug}`)]) assert.ok(r.body.includes(`<loc>${site}${p === "/" ? "/" : p}</loc>`), "faltou " + p);
  for (const p of ["/painel", "/entrar", "/acompanhar", "/entregador", "/convite"]) assert.ok(!r.body.includes(site + p), "sitemap não pode ter " + p);
});

await check("robots.txt bloqueia áreas privadas e aponta o sitemap", async () => {
  const r = await get("/robots.txt");
  assert.equal(r.status, 200);
  for (const p of ["/api/", "/painel", "/acompanhar/", "/entregador/", "/convite/"]) assert.ok(r.body.includes(`Disallow: ${p}`), "faltou Disallow " + p);
  assert.ok(!/Disallow: \/guias/.test(r.body), "guias não podem estar bloqueados");
  assert.ok(r.body.includes(`Sitemap: ${site}/sitemap.xml`));
});

await check("rodapé da página inicial leva aos guias", async () => {
  const r = await get("/");
  assert.equal(r.status, 200);
  assert.match(r.body, /<footer[\s\S]*href="\/guias"[\s\S]*Guias para estabelecimentos[\s\S]*<\/footer>/);
  assert.ok([site, site + "/"].includes(canonical(r.body)), "canonical da página inicial");
});

await check("páginas privadas com noindex", async () => {
  for (const p of ["/painel", "/entregador/teste", "/acompanhar/teste", "/convite/teste"]) {
    const r = await get(p);
    assert.match(r.headers.get("x-robots-tag") ?? "", /noindex/, p + " sem X-Robots-Tag noindex");
  }
  const entrar = await get("/entrar");
  assert.match(meta(entrar.body, "name", "robots") ?? "", /noindex/, "/entrar sem meta noindex");
});

console.log(`\n${passou} ok, ${falhou} com problema (${base})`);
assert.equal(falhou, 0);
