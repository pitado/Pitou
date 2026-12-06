// Faz um pedido pelo cardápio digital (servidor local de QA), como um cliente faria.
// Uso: node android-menu-order.mjs email senha slug "Nome do cliente"
const base = "http://localhost:3000";
const [email, password, slug, name = "Carlos Lima"] = process.argv.slice(2);
const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email, password }) });
const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
const menu = await (await fetch(base + "/api/painel/menu", { headers: { cookie } })).json();
const products = menu.products || menu.items || [];
const items = products.slice(0, 2).map((p, i) => ({ id: p.id, qty: i + 1 }));
const phone = "4499" + String(Date.now()).slice(-7);
const res = await fetch(`${base}/api/cardapio/${slug}/pedido`, {
  method: "POST", headers: { "Content-Type": "application/json", Origin: base, "x-forwarded-for": "10.9." + (Date.now() % 250) + ".7" },
  body: JSON.stringify({ customer_name: name, customer_phone: phone, destination: "Av. Brasil, 2000, Maringá - PR", payment_method: "pix", items }),
});
console.log("pedido do cardápio:", res.status, (await res.text()).slice(0, 200));
