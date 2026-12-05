// Cria dados de demonstração no servidor LOCAL de QA para o teste do app Android no emulador.
// Nunca roda contra produção. Imprime variáveis no formato CHAVE=valor.
const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(base)) { console.error("Recusado: só servidor local."); process.exit(1); }
let cookie = "";
async function call(path, body, method) {
  const res = await fetch(base + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { cookie } : {}), Origin: base },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}
const email = `android+${Date.now()}@pitou.test`, password = "senha-forte-123";
await call("/api/auth/signup", { name: "Miguel Teste", restaurant: "Pizzaria Pitou", email, password });
await call("/api/painel/settings", { address: "Av. Brasil, 1000, Maringá - PR", latitude: -23.4253, longitude: -51.9386 }, "PATCH").catch(e => console.error(e.message));
const c = await call("/api/painel/couriers", { name: "Rafa Moto", phone: "44988887777", vehicle_type: "moto", fee_per_delivery: "7,50" });
const token = c.courier_url.split("/entregador/")[1];
const courier = (await call("/api/painel")).couriers.find(x => x.name === "Rafa Moto");
const o = await call("/api/painel/orders", {
  customer_name: "Ana Souza", customer_phone: "44991112222", destination: "Rua Néo Alves Martins, 2500, Maringá - PR",
  destination_latitude: -23.4180, destination_longitude: -51.9330, total_amount: "52,90", delivery_fee: "6",
  payment_method: "pix", courier_id: courier.id,
});
// Cardápio digital com alguns itens (o complemento é ligado direto no banco local).
for (const [name, price, category] of [["Pizza Margherita", "49,90", "Pizzas"], ["Pizza Calabresa", "52,90", "Pizzas"], ["Guaraná 2 L", "12,00", "Bebidas"]])
  await call("/api/painel/menu", { name, price, category, description: "Feita na hora" }).catch(e => console.error(e.message));
let slug = (await call("/api/painel")).establishment?.slug || "";
if (process.env.E2E_PSQL_URL) {
  try {
    const { default: pg } = await import("pg");
    const db = new pg.Client({ connectionString: process.env.E2E_PSQL_URL }); await db.connect();
    await db.query("UPDATE establishments SET menu_enabled=true WHERE slug=$1", [slug]); await db.end();
  } catch (e) { console.error("menu_enabled:", e.message); }
}
// Código de entrega (o mesmo cálculo do servidor) para o entregador digitar no teste.
const { createHash } = await import("node:crypto");
const secret = process.env.DELIVERY_CODE_SECRET || process.env.DATABASE_URL || "";
const hex = createHash("sha256").update(`pitou-codigo-entrega:${secret}:${String(o.order.tracking_token).toLowerCase()}`).digest("hex");
console.log(`DELIVERY_CODE=${String(parseInt(hex.slice(0, 12), 16) % 10000).padStart(4, "0")}`);
console.log(`MENU_SLUG=${slug}`);
console.log(`OWNER_EMAIL=${email}`);
console.log(`OWNER_PASSWORD=${password}`);
console.log(`COURIER_TOKEN=${token}`);
console.log(`TRACKING_TOKEN=${o.order.tracking_token}`);
