// Lê no painel (servidor local) a última posição do entregador. Uso: node android-courier-check.mjs email senha
const base = "http://localhost:3000";
const [email, password] = process.argv.slice(2);
const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email, password }) });
const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
const p = await (await fetch(base + "/api/painel", { headers: { cookie } })).json();
const c = (p.couriers || []).find(x => x.name === "Rafa Moto") || {};
console.log(JSON.stringify({ last_latitude: c.last_latitude, last_longitude: c.last_longitude, last_seen_at: c.last_seen_at }));
