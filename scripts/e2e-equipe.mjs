// Teste de ponta a ponta da equipe: convite por link, papéis (dono, gerente, atendente), permissões,
// remoção de acesso, Minha conta (nome, senha, outros aparelhos), dados de cobrança e faturas.
// Cria dados de teste. Use só localmente ou numa branch de desenvolvimento do Neon, nunca em produção.
//   E2E_BASE_URL=http://localhost:3000 E2E_ADMIN_EMAIL=<um dos PITOU_ADMIN_EMAILS> node scripts/e2e-equipe.mjs
import assert from "node:assert/strict";

const base = (process.env.E2E_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const adminEmail = process.env.E2E_ADMIN_EMAIL || "";
if (!/localhost|127\.0\.0\.1/.test(base)) {
  console.error("Recusado: este teste cria contas e só roda localmente.");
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
const tokenOf = url => url.split("/convite/")[1];

const stamp = Date.now();
const owner = client(), manager = client(), staff = client(), stranger = client(), managerPhone = client();
const ownerEmail = `dono+${stamp}@pitou.test`, managerEmail = `gerente+${stamp}@pitou.test`, staffEmail = `atendente+${stamp}@pitou.test`;
let managerInvite = "", staffInvite = "", staffId = "", managerId = "";

await step("Dono cria a conta", async () => {
  const r = await owner("/api/auth/signup", { body: { name: "Dona Ana", restaurant: "Pizzaria Equipe", email: ownerEmail, password: "senha-forte-123" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const p = await owner("/api/painel");
  assert.equal(p.data.user.role, "owner");
});

await step("Dono convida gerente e atendente", async () => {
  let r = await owner("/api/painel/team", { body: { name: "Gui Gerente", email: managerEmail, role: "manager" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  managerInvite = tokenOf(r.data.invite_url);
  r = await owner("/api/painel/team", { body: { name: "Tati", email: staffEmail, role: "staff" } });
  assert.equal(r.status, 201);
  staffInvite = tokenOf(r.data.invite_url);
  const t = await owner("/api/painel/team");
  assert.equal(t.data.members.length, 1);
  assert.equal(t.data.invites.length, 2);
});

await step("Convite para e-mail já cadastrado é recusado", async () => {
  const r = await owner("/api/painel/team", { body: { name: "Eu", email: ownerEmail, role: "staff" } });
  assert.equal(r.status, 409);
});

await step("Novo link invalida o anterior", async () => {
  const old = staffInvite;
  const r = await owner("/api/painel/team", { body: { name: "Tati Atendente", email: staffEmail, role: "staff" } });
  assert.equal(r.status, 201);
  staffInvite = tokenOf(r.data.invite_url);
  assert.equal((await stranger("/api/invite/" + old)).status, 404);
  const info = await stranger("/api/invite/" + staffInvite);
  assert.equal(info.status, 200);
  assert.equal(info.data.establishment, "Pizzaria Equipe");
  assert.equal(info.data.name, "Tati Atendente");
});

await step("Convite inválido não revela nada", async () => {
  assert.equal((await stranger("/api/invite/" + "a".repeat(64))).status, 404);
  assert.equal((await stranger("/api/invite/abc")).status, 404);
});

await step("Gerente aceita o convite e entra", async () => {
  const r = await manager("/api/invite/" + managerInvite, { body: { name: "Gui Gerente", password: "gerente-123" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const p = await manager("/api/painel");
  assert.equal(p.status, 200);
  assert.equal(p.data.user.role, "manager");
  assert.equal(p.data.establishment.name, "Pizzaria Equipe");
  managerId = p.data.user.id;
});

await step("Link usado não funciona de novo", async () => {
  const r = await stranger("/api/invite/" + managerInvite, { body: { name: "Outro", password: "outra-senha-1" } });
  assert.equal(r.status, 409);
});

await step("Atendente aceita o convite", async () => {
  const r = await staff("/api/invite/" + staffInvite, { body: { name: "Tati", password: "atendente-123" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const p = await staff("/api/painel");
  assert.equal(p.data.user.role, "staff");
  staffId = p.data.user.id;
});

await step("Atendente cria pedido mas não mexe em entregadores, clientes, marca ou plano", async () => {
  const o = await staff("/api/painel/orders", { body: { customer_name: "Cliente", destination: "Rua A, 1", total_amount: "30" } });
  assert.equal(o.status, 201, JSON.stringify(o.data));
  assert.equal((await staff("/api/painel/history")).status, 200);
  assert.equal((await staff("/api/painel/customers?phone=44999990000")).status, 200);
  assert.equal((await staff("/api/painel/customers")).status, 403);
  assert.equal((await staff("/api/painel/couriers", { body: { name: "Moto" } })).status, 403);
  assert.equal((await staff("/api/painel/settings", { method: "PATCH", body: { name: "Hack" } })).status, 403);
  assert.equal((await staff("/api/painel/menu")).status, 403);
  assert.equal((await staff("/api/painel/team")).status, 403);
  assert.equal((await staff("/api/painel/billing/invoices")).status, 403);
  const b = await staff("/api/painel/billing");
  assert.equal(b.data.canManage, false);
  assert.equal(b.data.subscription, undefined);
});

await step("Gerente edita dados e entregadores, mas não plano, cobrança, pagamento ou equipe", async () => {
  assert.equal((await manager("/api/painel/settings", { method: "PATCH", body: { name: "Pizzaria Equipe Centro" } })).status, 200);
  assert.equal((await manager("/api/painel/couriers", { body: { name: "Moto Um" } })).status, 201);
  assert.equal((await manager("/api/painel/customers")).status, 200);
  assert.equal((await manager("/api/painel/settings", { method: "PATCH", body: { extra_couriers: 1 } })).status, 403);
  assert.equal((await manager("/api/painel/settings", { method: "PATCH", body: { menu_enabled: true } })).status, 403);
  assert.equal((await manager("/api/painel/settings", { method: "PATCH", body: { document: "12345678909" } })).status, 403);
  assert.equal((await manager("/api/painel/team")).status, 403);
  assert.equal((await manager("/api/painel/team", { body: { name: "X", email: "x@pitou.test", role: "manager" } })).status, 403);
  assert.equal((await manager("/api/painel/billing/pix", { body: {} })).status, 403);
  assert.equal((await manager("/api/painel/billing/cancel", { body: {} })).status, 403);
  assert.equal((await manager("/api/painel/team/" + staffId, { method: "DELETE" })).status, 403);
});

await step("Dono salva dados de cobrança (com validação)", async () => {
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { document: "11111111111" } })).status, 400);
  assert.equal((await owner("/api/painel/settings", { method: "PATCH", body: { contact_email: "sem-arroba" } })).status, 400);
  const r = await owner("/api/painel/settings", { method: "PATCH", body: { legal_name: "Ana Pizzas LTDA", document: "12.345.678/0001-95", contact_email: "Financeiro@Pitou.test" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const p = await owner("/api/painel");
  assert.equal(p.data.establishment.document, "12345678000195");
  assert.equal(p.data.establishment.contact_email, "financeiro@pitou.test");
  const b = await owner("/api/painel/billing");
  assert.equal(b.data.establishment.document, "12345678000195");
});

await step("Faturas: dono vê lista (vazia sem pagamentos)", async () => {
  const r = await owner("/api/painel/billing/invoices");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.invoices, []);
});

await step("Dono muda o papel do atendente para gerente e volta", async () => {
  assert.equal((await owner("/api/painel/team/" + staffId, { method: "PATCH", body: { role: "manager" } })).status, 200);
  assert.equal((await staff("/api/painel/customers")).status, 200);
  assert.equal((await owner("/api/painel/team/" + staffId, { method: "PATCH", body: { role: "staff" } })).status, 200);
  assert.equal((await staff("/api/painel/customers")).status, 403);
});

await step("Dono não consegue tirar o próprio acesso de dono", async () => {
  const p = await owner("/api/painel");
  assert.equal((await owner("/api/painel/team/" + p.data.user.id, { method: "PATCH", body: { role: "staff" } })).status, 404);
  assert.equal((await owner("/api/painel/team/" + p.data.user.id, { method: "DELETE" })).status, 404);
});

await step("Dono de outro estabelecimento não mexe nesta equipe", async () => {
  const r = await stranger("/api/auth/signup", { body: { name: "Rival", restaurant: "Outra Pizzaria", email: `rival+${stamp}@pitou.test`, password: "senha-forte-123" } });
  assert.equal(r.status, 201);
  assert.equal((await stranger("/api/painel/team/" + staffId, { method: "DELETE" })).status, 404);
  assert.equal((await stranger("/api/painel/team/" + staffId, { method: "PATCH", body: { role: "manager" } })).status, 404);
});

await step("Remover acesso derruba a sessão na hora", async () => {
  assert.equal((await owner("/api/painel/team/" + staffId, { method: "DELETE" })).status, 200);
  assert.equal((await staff("/api/painel")).status, 401);
  const login = await client()("/api/auth/login", { body: { email: staffEmail, password: "atendente-123" } });
  assert.equal(login.status, 401);
});

await step("Cancelar convite em aberto", async () => {
  const r = await owner("/api/painel/team", { body: { name: "Temp", email: `temp+${stamp}@pitou.test`, role: "staff" } });
  const token = tokenOf(r.data.invite_url);
  const t = await owner("/api/painel/team");
  const inv = t.data.invites.find(i => i.name === "Temp");
  assert.equal((await owner("/api/painel/team/" + inv.id, { method: "DELETE" })).status, 200);
  assert.equal((await stranger("/api/invite/" + token)).status, 404);
});

await step("Minha conta: nome, senha e sair dos outros aparelhos", async () => {
  const login = await managerPhone("/api/auth/login", { body: { email: managerEmail, password: "gerente-123" } });
  assert.equal(login.status, 200);
  assert.equal((await manager("/api/painel/profile", { body: { action: "name", name: "Guilherme" } })).status, 200);
  assert.equal((await manager("/api/painel")).data.user.name, "Guilherme");
  assert.equal((await manager("/api/painel/profile", { body: { action: "password", current: "errada", next: "nova-senha-123" } })).status, 400);
  assert.equal((await manager("/api/painel/profile", { body: { action: "password", current: "gerente-123", next: "nova-senha-123" } })).status, 200);
  assert.equal((await manager("/api/painel")).status, 200, "a sessão atual continua");
  assert.equal((await managerPhone("/api/painel")).status, 401, "o outro aparelho sai");
  assert.equal((await managerPhone("/api/auth/login", { body: { email: managerEmail, password: "nova-senha-123" } })).status, 200);
  const r = await manager("/api/painel/profile", { body: { action: "logout_others" } });
  assert.equal(r.data.ended, 1);
  assert.equal((await managerPhone("/api/painel")).status, 401);
});

if (adminEmail) await step("Equipe do administrador também tem acesso livre", async () => {
  const admin = client(), helper = client();
  let r = await admin("/api/auth/signup", { body: { name: "Admin", restaurant: "Loja Admin", email: adminEmail, password: "senha-forte-123" } });
  if (r.status === 409) r = await admin("/api/auth/login", { body: { email: adminEmail, password: "senha-forte-123" } });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  r = await admin("/api/painel/team", { body: { name: "Ajudante", email: `ajudante+${stamp}@pitou.test`, role: "staff" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  await helper("/api/invite/" + tokenOf(r.data.invite_url), { body: { name: "Ajudante", password: "ajudante-123" } });
  const p = await helper("/api/painel");
  assert.equal(p.data.access.reason, "admin");
});

console.log(`\n${passed} passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
