// Gera pelo painel (servidor local) o código de acesso do entregador ao app. Uso: node android-courier-code.mjs email senha
const base = "http://localhost:3000";
const [email, password] = process.argv.slice(2);
const r = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ email, password }) });
const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
const p = await (await fetch(base + "/api/painel", { headers: { cookie } })).json();
const c = (p.couriers || []).find(x => x.name === "Rafa Moto");
const res = await fetch(base + "/api/painel/couriers/" + c.id, { method: "PATCH", headers: { cookie, "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ action: "app_code" }) });
const j = await res.json();
if (!j.code) { console.error("sem código", res.status, JSON.stringify(j)); process.exit(1); }
console.log(`APP_CODE=${j.code}`);
console.log(`APP_PHONE=${j.phone}`);
