// Teste da operação: pagamento/troco/taxa no pedido, meta de tempo, entregador (veículo, valor por entrega, última posição),
// repasse e acerto, histórico (gráficos, por entregador, planilha CSV) e isolamento entre estabelecimentos.
// Cria dados de teste. Use só em ambiente local ou numa branch de desenvolvimento do Neon, nunca em produção.
//   E2E_BASE_URL=http://localhost:3000 node scripts/e2e-operacao.mjs
import assert from "node:assert/strict";

const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
if (/pitou\.com\.br|workers\.dev/.test(base) && !process.env.E2E_ALLOW_REMOTE) {
  console.error("Recusado: este teste cria contas. Defina E2E_ALLOW_REMOTE=1 se tiver certeza.");
  process.exit(1);
}
let passed = 0, failed = 0;
function client() {
  let cookie = "";
  return async function call(path, { method, body, raw } = {}) {
    const res = await fetch(base + path, {
      method: method || (body ? "POST" : "GET"),
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { cookie } : {}), Origin: base },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    if (raw) return { status: res.status, headers: res.headers, text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer()) };
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
}
async function step(name, fn) {
  try { await fn(); passed++; console.log("PASS", name); }
  catch (err) { failed++; console.error("FAIL", name, "\n  ", err.message); }
}
const owner = client(), other = client(), courierClient = client();
const stamp = Date.now();
let courier = null, courierToken = "", orderId = "", order2 = "";

await step("Cria conta e entregador com veículo e valor por entrega", async () => {
  assert.equal((await owner("/api/auth/signup", { body: { name: "Op Teste", restaurant: "Operação Teste", email: `op+${stamp}@pitou.test`, password: "senha-forte-123" } })).status, 201);
  const bad = await owner("/api/painel/couriers", { body: { name: "Caro", fee_per_delivery: "5000" } });
  assert.equal(bad.status, 400);
  const r = await owner("/api/painel/couriers", { body: { name: "Rafa Moto", phone: "44988887777", vehicle_type: "bike", fee_per_delivery: "7,50" } });
  assert.equal(r.status, 201);
  courierToken = r.data.courier_url.split("/entregador/")[1];
  const p = await owner("/api/painel");
  courier = p.data.couriers.find(c => c.name === "Rafa Moto");
  assert.equal(courier.vehicle_type, "bike");
  assert.equal(courier.fee_per_delivery, 7.5);
  assert.equal(p.data.establishment.delivery_target_minutes, 45);
});

await step("Meta de entrega: valida e salva", async () => {
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { delivery_target_minutes: 5 } })).status, 400);
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { delivery_target_minutes: 30 } })).status, 200);
  assert.equal((await owner("/api/painel")).data.establishment.delivery_target_minutes, 30);
});

await step("Pedido com dinheiro, troco e taxa de entrega", async () => {
  assert.equal((await owner("/api/painel/orders", { body: { customer_name: "Ana", destination: "Rua A, 10", payment_method: "boleto" } })).status, 400);
  const r = await owner("/api/painel/orders", { body: {
    customer_name: "Ana Souza", customer_phone: "44991112222", destination: "Rua das Flores, 120", total_amount: "52,90",
    delivery_fee: "6", payment_method: "dinheiro", change_for: "100", courier_id: courier.id,
  } });
  assert.equal(r.status, 201);
  orderId = r.data.order.id;
  const o = (await owner("/api/painel")).data.orders.find(x => x.id === orderId);
  assert.equal(o.payment_method, "dinheiro");
  assert.equal(o.change_for, 100);
  assert.equal(o.delivery_fee, 6);
  assert.equal(o.courier_phone, "44988887777");
});

await step("Troco só vale para dinheiro; edição muda pagamento e taxa", async () => {
  const r = await owner("/api/painel/orders", { body: { customer_name: "Bruno", destination: "Av. Brasil, 500", payment_method: "pix", change_for: "50", total_amount: "30" } });
  assert.equal(r.status, 201);
  order2 = r.data.order.id;
  let o = (await owner("/api/painel")).data.orders.find(x => x.id === order2);
  assert.equal(o.change_for, null);
  const e = await owner(`/api/painel/orders/${order2}`, { method: "PATCH", body: { action: "edit", customer_name: "Bruno Lima", destination: "Av. Brasil, 500", payment_method: "cartao", delivery_fee: "4,50" } });
  assert.equal(e.status, 200, JSON.stringify(e.data));
  o = (await owner("/api/painel")).data.orders.find(x => x.id === order2);
  assert.equal(o.payment_method, "cartao");
  assert.equal(o.delivery_fee, 4.5);
  assert.equal(o.customer_name, "Bruno Lima");
});

await step("Cliente conhecido traz o último endereço", async () => {
  const r = await owner("/api/painel/customers?phone=44991112222");
  assert.equal(r.data.customer.last_destination, "Rua das Flores, 120");
});

await step("Entregador vê pagamento, envia GPS e a última posição fica salva", async () => {
  const g = await courierClient(`/api/courier/${courierToken}`);
  const o = g.data.orders.find(x => x.id === orderId);
  assert.equal(o.payment_method, "dinheiro");
  assert.equal(o.change_for, 100);
  assert.equal((await courierClient(`/api/courier/${courierToken}`, { body: { order_id: orderId, action: "status", status: "on_route" } })).status, 200);
  assert.equal((await courierClient(`/api/courier/${courierToken}`, { body: { order_id: orderId, action: "location", latitude: -23.42, longitude: -51.93, accuracy_m: 10 } })).status, 200);
  const c = (await owner("/api/painel")).data.couriers.find(x => x.id === courier.id);
  assert.equal(c.last_latitude, -23.42);
  assert.ok(c.last_seen);
});

await step("Entrega concluída congela o repasse e entra no 'a pagar'", async () => {
  assert.equal((await owner(`/api/painel/orders/${orderId}`, { method: "PATCH", body: { action: "status", status: "delivered" } })).status, 200);
  // Mudar o valor depois não altera entregas já concluídas.
  assert.equal((await owner(`/api/painel/couriers/${courier.id}`, { method: "PATCH", body: { action: "edit", name: "Rafa Moto", phone: "44988887777", fee_per_delivery: "9" } })).status, 200);
  const s = (await owner("/api/painel/couriers")).data.stats.find(x => x.id === courier.id);
  assert.equal(s.today_delivered, 1);
  assert.equal(s.unpaid_deliveries, 1);
  assert.equal(s.unpaid_amount, 7.5);
  const c = (await owner("/api/painel")).data.couriers.find(x => x.id === courier.id);
  assert.equal(c.last_latitude, -23.42, "posição continua depois da entrega");
});

await step("Acerto paga as pendentes e não paga duas vezes", async () => {
  const r = await owner(`/api/painel/couriers/${courier.id}`, { method: "PATCH", body: { action: "settle" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.payout.amount, 7.5);
  assert.equal(r.data.payout.deliveries, 1);
  assert.equal((await owner(`/api/painel/couriers/${courier.id}`, { method: "PATCH", body: { action: "settle" } })).status, 409);
  const s = (await owner("/api/painel/couriers")).data.stats.find(x => x.id === courier.id);
  assert.equal(s.unpaid_amount, 0);
  const d = await owner(`/api/painel/couriers/${courier.id}`);
  assert.equal(d.data.payouts.length, 1);
  assert.equal(d.data.recent[0].paid, true);
});

await step("Histórico: totais, por dia, por entregador, horas e filtro de pagamento", async () => {
  assert.equal((await owner(`/api/painel/orders/${order2}`, { method: "PATCH", body: { action: "status", status: "cancelled" } })).status, 200);
  const r = await owner("/api/painel/history");
  assert.equal(r.status, 200);
  assert.equal(r.data.totals.delivered, 1);
  assert.equal(r.data.totals.cancelled, 1);
  assert.equal(r.data.totals.delivery_fees, 6);
  assert.equal(r.data.totals.courier_fees, 7.5);
  assert.equal(r.data.days.length, 1);
  assert.equal(r.data.byCourier.find(c => c.name === "Rafa Moto").delivered, 1);
  assert.ok(r.data.hours.length >= 1);
  const pix = await owner("/api/painel/history?payment=dinheiro");
  assert.equal(pix.data.orders.length, 1);
  assert.equal((await owner("/api/painel/history?payment=boleto")).status, 400);
});

await step("Planilha CSV com cabeçalho, acentos e proteção contra fórmulas", async () => {
  await owner("/api/painel/orders", { body: { customer_name: "=HYPERLINK(\"x\")", destination: "Rua; com ponto e vírgula, 1" } }).then(async r => {
    await owner(`/api/painel/orders/${r.data.order.id}`, { method: "PATCH", body: { action: "status", status: "cancelled" } });
  });
  const r = await owner("/api/painel/history?format=csv", { raw: true });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/csv/);
  assert.match(r.headers.get("content-disposition"), /attachment/);
  assert.ok(r.text.startsWith("﻿Nº;Data;Situação"));
  assert.ok(r.text.includes("'=HYPERLINK"), "fórmula neutralizada");
  assert.ok(r.text.includes('"Rua; com ponto e vírgula, 1"'));
  assert.ok(r.text.includes("Dinheiro"));
});

await step("Outro estabelecimento não vê nem paga entregadores alheios", async () => {
  await other("/api/auth/signup", { body: { name: "Outro", restaurant: "Outro Lugar", email: `op2+${stamp}@pitou.test`, password: "senha-forte-123" } });
  assert.equal((await other(`/api/painel/couriers/${courier.id}`)).status, 404);
  assert.equal((await other(`/api/painel/couriers/${courier.id}`, { method: "PATCH", body: { action: "settle" } })).status, 404);
  assert.equal((await other("/api/painel/couriers")).data.stats.length, 0);
  assert.equal((await other("/api/painel/history")).data.totals.total, 0);
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
