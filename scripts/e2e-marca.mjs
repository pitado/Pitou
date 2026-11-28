// Teste da marca do estabelecimento: logo e fundo enviados, cor, tema (fundo, estampa, fonte, cantos), recado e onde aparecem (painel, cliente, entregador, cardápio).
// Cria dados de teste. Use só em ambiente local ou numa branch de desenvolvimento do Neon, nunca em produção.
//   E2E_BASE_URL=http://localhost:3000 node scripts/e2e-marca.mjs
import assert from "node:assert/strict";

const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
if (/pitou\.com\.br|workers\.dev/.test(base) && !process.env.E2E_ALLOW_REMOTE) {
  console.error("Recusado: este teste cria contas. Defina E2E_ALLOW_REMOTE=1 se tiver certeza.");
  process.exit(1);
}
let passed = 0, failed = 0;
function client() {
  let cookie = "";
  return async function call(path, { method, body } = {}) {
    const res = await fetch(base + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { cookie } : {}), Origin: base },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
}
async function step(name, fn) {
  try { await fn(); passed++; console.log("PASS", name); }
  catch (err) { failed++; console.error("FAIL", name, "\n  ", err.message); }
}

// PNG 1x1 vermelho.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const owner = client(), anon = client();
const stamp = Date.now();
let logoUrl = "", tracking = "", courierToken = "", slug = "";

await step("Cria conta", async () => {
  const r = await owner("/api/auth/signup", { body: { name: "Dona Marca", restaurant: "Açaí da Marca", email: `marca+${stamp}@pitou.test`, password: "senha-forte-123" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
});
await step("Sem marca própria: sem logo e sem cor", async () => {
  const e = (await owner("/api/painel")).data.establishment;
  assert.equal(e.logo_url, null); assert.equal(e.brand_color, null); assert.equal(e.customer_message, null);
});
await step("Recusa arquivo que não é imagem", async () => {
  assert.equal((await owner("/api/painel/marca", { body: { kind: "logo", image: "data:image/png;base64,PHN2Zz48L3N2Zz4=" } })).status, 400);
  assert.equal((await owner("/api/painel/marca", { body: { kind: "logo", image: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" } })).status, 400);
});
await step("Recusa logo grande demais", async () => {
  const big = "data:image/png;base64," + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(320_000)]).toString("base64");
  assert.equal((await owner("/api/painel/marca", { body: { kind: "logo", image: big } })).status, 413);
});
await step("Envio de logo exige login", async () => {
  assert.equal((await anon("/api/painel/marca", { body: { kind: "logo", image: PNG } })).status, 401);
});
await step("Envia a logo e ela é servida com cache", async () => {
  assert.equal((await owner("/api/painel/marca", { body: { kind: "capa", image: PNG } })).status, 400);
  const r = await owner("/api/painel/marca", { body: { kind: "logo", image: PNG } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  logoUrl = r.data.url;
  assert.match(logoUrl, /^\/api\/marca\/[0-9a-f-]{36}\/logo\?v=/);
  const img = await fetch(base + logoUrl);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.match(img.headers.get("cache-control") || "", /immutable/);
  assert.equal(Buffer.from(await img.arrayBuffer())[1], 0x50);
  assert.equal((await owner("/api/painel")).data.establishment.logo_url, logoUrl);
});
await step("Salva cor e recado; recusa cor inválida", async () => {
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { brand_color: "azul" } })).status, 400);
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { brand_color: "#7C3AED", customer_message: "Obrigado pelo pedido!" } })).status, 200);
  const e = (await owner("/api/painel")).data.establishment;
  assert.equal(e.brand_color, "#7C3AED"); assert.equal(e.customer_message, "Obrigado pelo pedido!");
});
await step("Imagem de fundo vai para o tema e não é apagada ao salvar o resto", async () => {
  const r = await owner("/api/painel/marca", { body: { kind: "fundo", image: PNG } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.url, /\/fundo\?v=/);
  const save = await owner("/api/painel/settings", { method: "PATCH", body: { theme: { bg: "#fff7ed", pattern: "dots", font: "manuscrita", corners: "square", bg_image: "https://evil.example/x.png", extra: "<script>" } } });
  assert.equal(save.status, 200, JSON.stringify(save.data));
  const t = (await owner("/api/painel")).data.establishment.theme;
  assert.deepEqual(t, { bg: "#FFF7ED", pattern: "dots", font: "manuscrita", corners: "square", bg_image: r.data.url });
  assert.equal((await fetch(base + r.data.url)).status, 200);
});
await step("Cliente vê logo, cor e recado no acompanhamento", async () => {
  const c = await owner("/api/painel/couriers", { body: { name: "Rafa" } });
  courierToken = c.data.courier_url.split("/entregador/")[1];
  const o = await owner("/api/painel/orders", { body: { customer_name: "Lia", customer_phone: "44987654321", destination: "Rua A, 10", courier_id: c.data.courier.id } });
  tracking = o.data.order.tracking_token;
  const t = (await anon(`/api/tracking/${tracking}`)).data.order;
  assert.equal(t.logo_url, logoUrl); assert.equal(t.brand_color, "#7C3AED"); assert.equal(t.customer_message, "Obrigado pelo pedido!");
  assert.equal(t.theme.font, "manuscrita");
});
await step("Entregador vê logo e cor", async () => {
  const d = (await anon(`/api/courier/${courierToken}`)).data.courier;
  assert.equal(d.logo_url, logoUrl); assert.equal(d.brand_color, "#7C3AED"); assert.equal(d.theme.pattern, "dots");
});
await step("Cardápio usa a logo (endereço completo no JSON-LD)", async () => {
  slug = (await owner("/api/painel")).data.establishment.slug;
  await owner("/api/painel/settings", { method: "PATCH", body: { menu_enabled: true } });
  const html = await (await fetch(`${base}/m/${slug}`)).text();
  assert.ok(html.includes(logoUrl.replace("?", "?").replace(/&/g, "&amp;")) || html.includes(logoUrl), "logo no HTML");
  assert.ok(html.includes("https://pitou.com.br" + logoUrl), "logo absoluta no JSON-LD");
  assert.ok(html.includes("--p-lime"), "cor aplicada");
  assert.ok(html.includes("fonts.googleapis.com/css2?family=Pacifico"), "fonte carregada");
});
await step("Estampas de delivery são aceitas e preservam o fundo enviado", async () => {
  const before = (await owner("/api/painel")).data.establishment.theme;
  for (const pattern of ["food", "snacks", "courier", "map", "packaging"]) {
    const save = await owner("/api/painel/settings", { method: "PATCH", body: { theme: { ...before, pattern } } });
    assert.equal(save.status, 200);
    const t = (await owner("/api/painel")).data.establishment.theme;
    assert.equal(t.pattern, pattern);
    assert.equal(t.bg_image, before.bg_image);
    assert.equal((await anon(`/api/tracking/${tracking}`)).data.order.theme.pattern, pattern);
    assert.equal((await anon(`/api/courier/${courierToken}`)).data.courier.theme.pattern, pattern);
  }
});
await step("Remove a logo e volta o padrão", async () => {
  assert.equal((await owner("/api/painel/marca?kind=logo", { method: "DELETE" })).status, 200);
  assert.equal((await owner("/api/painel/marca?kind=fundo", { method: "DELETE" })).status, 200);
  assert.equal((await owner("/api/painel")).data.establishment.theme.bg_image, undefined);
  assert.equal((await owner("/api/painel")).data.establishment.logo_url, null);
  assert.equal((await fetch(base + logoUrl)).status, 404);
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { brand_color: "", theme: {} } })).status, 200);
  assert.deepEqual((await owner("/api/painel")).data.establishment.theme, {});
  assert.equal((await owner("/api/painel")).data.establishment.brand_color, null);
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
