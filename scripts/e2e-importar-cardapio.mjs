// Teste da importação de cardápio: leitura de planilha/texto, leitura por IA (com um Claude falso) e gravação revisada.
// Cria dados de teste. Use só em ambiente local ou numa branch de desenvolvimento do Neon, nunca em produção.
//   E2E_BASE_URL=http://localhost:3000 node scripts/e2e-importar-cardapio.mjs
// Para a parte de foto/PDF, o servidor precisa de ANTHROPIC_API_KEY (pode ser falsa com ANTHROPIC_BASE_URL apontando para um servidor de teste).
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

const owner = client(), other = client(), anon = client();
const stamp = Date.now();
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

await step("Cria contas", async () => {
  for (const [c, n] of [[owner, "a"], [other, "b"]]) {
    const r = await c("/api/auth/signup", { body: { name: "Dono Cardápio", restaurant: `Lanchonete ${n}`, email: `cardapio-${n}+${stamp}@pitou.test`, password: "senha-forte-123" } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
  }
});
await step("Importação exige login", async () => {
  assert.equal((await anon("/api/painel/menu/import", { body: { text: "X 1,00" } })).status, 401);
  assert.equal((await anon("/api/painel/menu/import", { method: "PUT", body: { items: [{ name: "X", price: 1 }] } })).status, 401);
});
await step("Diz se a leitura por foto está ligada", async () => {
  const r = await owner("/api/painel/menu/import");
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.ai, "boolean");
});
await step("Lê planilha colada (ponto e vírgula, aspas, R$)", async () => {
  const text = 'nome;preço;categoria;descrição\nPizza Calabresa;49,90;Pizzas;"Molho, mussarela; calabresa"\nGuaraná 2L;R$ 12,50;Bebidas;\nSem preço;;Bebidas;';
  const r = await owner("/api/painel/menu/import", { body: { text } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.source, "planilha");
  assert.deepEqual(r.data.items.map(i => [i.name, i.price, i.category]), [["Pizza Calabresa", 49.9, "Pizzas"], ["Guaraná 2L", 12.5, "Bebidas"], ["Sem preço", null, "Bebidas"]]);
  assert.equal(r.data.items[0].description, "Molho, mussarela; calabresa");
});
await step("Lê texto livre com categorias e descrições", async () => {
  const text = "LANCHES\nX-Burger ........ R$ 22,90\nPão, carne 150g, queijo e molho da casa\nX-Salada R$ 24,50\n\nBebidas\nCoca-Cola lata\nR$ 6,00";
  const r = await owner("/api/painel/menu/import", { body: { text } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.items.map(i => [i.name, i.price, i.category]), [["X-Burger", 22.9, "Lanches"], ["X-Salada", 24.5, "Lanches"], ["Coca-Cola lata", 6, "Bebidas"]]);
  assert.equal(r.data.items[0].description, "Pão, carne 150g, queijo e molho da casa");
});
await step("Leitura não salva nada", async () => {
  assert.equal((await owner("/api/painel/menu")).data.products.length, 0);
});
await step("Recusa arquivo que não é foto nem PDF", async () => {
  assert.equal((await owner("/api/painel/menu/import", { body: { files: [{ media_type: "text/html", data: "PGgxPg==" }] } })).status, 400);
  assert.equal((await owner("/api/painel/menu/import", { body: { files: [{ media_type: "image/png", data: "não é base64" }] } })).status, 400);
  const many = Array.from({ length: 7 }, () => ({ media_type: "image/png", data: PNG }));
  assert.equal((await owner("/api/painel/menu/import", { body: { files: many } })).status, 400);
});
const ai = (await owner("/api/painel/menu/import")).data.ai;
if (process.env.E2E_REQUIRE_AI === "1") await step("IA deve estar habilitada no ambiente isolado", async () => assert.equal(ai, true));
if (ai) await step("Lê foto por IA e normaliza o resultado", async () => {
  const r = await owner("/api/painel/menu/import", { body: { files: [{ media_type: "image/png", data: PNG }] } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.source, "ia");
  assert.ok(r.data.items.length > 0);
  if (process.env.E2E_REQUIRE_AI === "1") assert.deepEqual(r.data.items.map(i => [i.name, i.price]), [["QA Pizza", 29.9], ["QA Suco", null]]);
  for (const i of r.data.items) assert.ok(typeof i.name === "string" && (i.price === null || typeof i.price === "number"));
});
else console.log("SKIP leitura por IA (servidor sem ANTHROPIC_API_KEY)");
await step("Não salva item sem preço", async () => {
  const r = await owner("/api/painel/menu/import", { method: "PUT", body: { items: [{ name: "Água", price: 3 }, { name: "Suco", price: "" }] } });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Suco/);
  assert.equal((await owner("/api/painel/menu")).data.products.length, 0);
});
await step("Salva os itens revisados", async () => {
  const items = [
    { name: "X-Burger", price: "22,90", category: "Lanches", description: "Pão e carne" },
    { name: "X-Salada", price: 24.5, category: "Lanches", description: "" },
    { name: "x-salada", price: 30, category: "lanches", description: "" }, // repetido no mesmo envio
    { name: "Coca-Cola lata", price: "6", category: "Bebidas", description: "", photo_url: "http://inseguro.test/a.jpg" },
  ];
  const r = await owner("/api/painel/menu/import", { method: "PUT", body: { items } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data, { inserted: 3, updated: 0, skipped: 0 });
  const products = (await owner("/api/painel/menu")).data.products;
  assert.equal(products.length, 3);
  const coke = products.find(p => p.name === "Coca-Cola lata");
  assert.equal(coke.photo_url, null);
  assert.equal(coke.available, true);
  assert.equal(products.find(p => p.name === "X-Burger").price, 22.9);
});
await step("Reimportar atualiza preço sem duplicar", async () => {
  const r = await owner("/api/painel/menu/import", { method: "PUT", body: { update_existing: true, items: [{ name: "x-burger", price: "25,00", category: "LANCHES", description: "" }, { name: "Batata", price: 15, category: "Porções" }] } });
  assert.deepEqual(r.data, { inserted: 1, updated: 1, skipped: 0 });
  const products = (await owner("/api/painel/menu")).data.products;
  assert.equal(products.length, 4);
  const burger = products.find(p => p.name === "X-Burger");
  assert.equal(burger.price, 25);
  assert.equal(burger.description, "Pão e carne", "descrição vazia não apaga a existente");
});
await step("Reimportar sem atualizar pula os existentes", async () => {
  const r = await owner("/api/painel/menu/import", { method: "PUT", body: { update_existing: false, items: [{ name: "X-Burger", price: 99, category: "Lanches" }] } });
  assert.deepEqual(r.data, { inserted: 0, updated: 0, skipped: 1 });
  assert.equal((await owner("/api/painel/menu")).data.products.find(p => p.name === "X-Burger").price, 25);
});
await step("Respeita o limite de 300 produtos sem salvar pela metade", async () => {
  const items = Array.from({ length: 297 }, (_, i) => ({ name: `Produto ${i}`, price: 1, category: "Teste" }));
  items.push({ name: "X-Burger", price: 1, category: "Lanches" });
  const r = await owner("/api/painel/menu/import", { method: "PUT", body: { update_existing: true, items } });
  assert.equal(r.status, 409, JSON.stringify(r.data));
  const products = (await owner("/api/painel/menu")).data.products;
  assert.equal(products.length, 4);
  assert.equal(products.find(p => p.name === "X-Burger").price, 25, "nada foi atualizado");
  const ok = await owner("/api/painel/menu/import", { method: "PUT", body: { items: items.slice(0, 296) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal((await owner("/api/painel/menu")).data.products.length, 300);
});
await step("Cada estabelecimento só mexe no próprio cardápio", async () => {
  const r = await other("/api/painel/menu/import", { method: "PUT", body: { update_existing: true, items: [{ name: "X-Burger", price: 1, category: "Lanches" }] } });
  assert.deepEqual(r.data, { inserted: 1, updated: 0, skipped: 0 });
  assert.equal((await owner("/api/painel/menu")).data.products.find(p => p.name === "X-Burger").price, 25);
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
