// Teste de ponta a ponta: pedido feito no cardápio digital cai no painel como "aguardando confirmação".
// Cria dados de teste. Use só em ambiente local ou numa branch de desenvolvimento do Neon, nunca em produção.
//   E2E_BASE_URL=http://localhost:3000 node scripts/e2e-pedidos-cardapio.mjs
import assert from "node:assert/strict";

const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
if (/pitou\.com\.br|workers\.dev/.test(base) && !process.env.E2E_ALLOW_REMOTE) {
  console.error("Recusado: este teste cria contas. Defina E2E_ALLOW_REMOTE=1 se tiver certeza.");
  process.exit(1);
}
let passed = 0, failed = 0;
function client(ip) {
  let cookie = "";
  return async function call(path, { method, body } = {}) {
    const res = await fetch(base + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { cookie } : {}), Origin: base, ...(ip ? { "cf-connecting-ip": ip } : {}) },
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

const owner = client(), customer = client("203.0.113." + (Date.now() % 200)), spammer = client("198.51.100." + (Date.now() % 200));
const stamp = Date.now();
let slug = "", products = [], menuOrderId = "", secondId = "";

await step("Loja com cardápio ativo", async () => {
  assert.equal((await owner("/api/auth/signup", { body: { name: "Dono", restaurant: "Cardápio Teste", email: `cardapio+${stamp}@pitou.test`, password: "senha-forte-123", phone: "(44) 99999-0000" } })).status, 201);
  slug = (await owner("/api/auth/me")).data.establishment.slug;
  for (const [name, price] of [["Pizza", "45,00"], ["Refri", "8,50"]]) {
    const r = await owner("/api/painel/menu", { body: { name, price, category: "Pizzas" } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    products.push({ id: r.data.id });
  }
});
await step("Cardápio desligado não aceita pedido", async () => {
  const r = await customer(`/api/cardapio/${slug}/pedido`, { body: { customer_name: "Ana", customer_phone: "44991112222", destination: "Rua A, 10", items: [{ id: products[0].id, qty: 1 }] } });
  assert.equal(r.status, 404);
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { menu_enabled: true } })).status, 200);
});
await step("Valida nome, WhatsApp, endereço e itens", async () => {
  const base = { customer_name: "Ana", customer_phone: "44991112222", destination: "Rua A, 10", items: [{ id: products[0].id, qty: 1 }] };
  assert.equal((await customer(`/api/cardapio/${slug}/pedido`, { body: { ...base, customer_phone: "123" } })).status, 400);
  assert.equal((await customer(`/api/cardapio/${slug}/pedido`, { body: { ...base, destination: "" } })).status, 400);
  assert.equal((await customer(`/api/cardapio/${slug}/pedido`, { body: { ...base, items: [] } })).status, 400);
  assert.equal((await customer(`/api/cardapio/${slug}/pedido`, { body: { ...base, items: [{ id: "00000000-0000-4000-8000-000000000000", qty: 1 }] } })).status, 409);
});
await step("Pedido do cardápio usa o preço do cardápio", async () => {
  const r = await customer(`/api/cardapio/${slug}/pedido`, { body: {
    customer_name: "Ana Cliente", customer_phone: "(44) 99111-2222", destination: "Rua das Flores, 120", notes: "sem cebola",
    payment_method: "dinheiro", change_for: "100", price: 1, items: [{ id: products[0].id, qty: 2, price: 0.01 }, { id: products[1].id, qty: 1 }],
  } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.total, 98.5);
  assert.match(r.data.code, /^[0-9A-F]{6}$/);
  menuOrderId = r.data.id;
});
await step("Painel mostra o pedido aguardando confirmação", async () => {
  const r = await owner("/api/painel");
  const m = r.data.menuOrders.find(o => o.id === menuOrderId);
  assert.ok(m, "pedido não apareceu");
  assert.equal(m.customer_phone, "44991112222");
  assert.equal(m.payment_method, "dinheiro");
  assert.equal(m.change_for, 100);
  assert.equal(m.items.length, 2);
});
await step("Aceitar cria o pedido e tira da fila; aceitar de novo é recusado", async () => {
  const body = { customer_name: "Ana Cliente", customer_phone: "44991112222", destination: "Rua das Flores, 120", total_amount: "98,50", menu_order_id: menuOrderId, payment_method: "dinheiro", change_for: "100" };
  const r = await owner("/api/painel/orders", { body });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal((await owner("/api/painel/orders", { body })).status, 409);
  const o = await owner("/api/painel");
  assert.ok(!o.data.menuOrders.some(m => m.id === menuOrderId));
  assert.ok(o.data.orders.some(x => x.id === r.data.order.id));
});
await step("Recusar tira da fila", async () => {
  const r = await customer(`/api/cardapio/${slug}/pedido`, { body: { customer_name: "Bruno", customer_phone: "44993334444", destination: "Av. Brasil, 500", items: [{ id: products[1].id, qty: 3 }] } });
  assert.equal(r.status, 201);
  secondId = r.data.id;
  assert.equal((await owner(`/api/painel/menu-orders/${secondId}`, { method: "PATCH", body: { action: "reject" } })).status, 200);
  assert.equal((await owner(`/api/painel/menu-orders/${secondId}`, { method: "PATCH", body: { action: "reject" } })).status, 409);
  assert.equal((await owner(`/api/painel/orders`, { body: { customer_name: "Bruno", destination: "Av. Brasil, 500", menu_order_id: secondId } })).status, 409);
});
await step("Outra loja não vê nem mexe nos pedidos", async () => {
  const other = client();
  await other("/api/auth/signup", { body: { name: "Outro", restaurant: "Outra Loja", email: `outra+${stamp}@pitou.test`, password: "senha-forte-123" } });
  const r = await customer(`/api/cardapio/${slug}/pedido`, { body: { customer_name: "Carla", customer_phone: "44995556666", destination: "Rua C, 30", items: [{ id: products[0].id, qty: 1 }] } });
  assert.equal((await other("/api/painel")).data.menuOrders.length, 0);
  assert.equal((await other(`/api/painel/menu-orders/${r.data.id}`, { method: "PATCH", body: { action: "reject" } })).status, 409);
  assert.equal((await other(`/api/painel/orders`, { body: { customer_name: "Carla", destination: "Rua C, 30", menu_order_id: r.data.id } })).status, 409);
});
await step("Limite por IP contra abuso", async () => {
  let last = 0;
  for (let i = 0; i < 6; i++) last = (await spammer(`/api/cardapio/${slug}/pedido`, { body: { customer_name: "Spam", customer_phone: `4499000${String(1000 + i)}`, destination: "Rua X, 1", items: [{ id: products[1].id, qty: 1 }] } })).status;
  assert.equal(last, 429);
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
