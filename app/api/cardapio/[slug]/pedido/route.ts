import { db } from "../../../../../lib/db";
import { customerPhone } from "../../../../../lib/cashback";
import { fail, money, ok, readJson, text } from "../../../../../lib/http";
import { accessFor, billingColumns } from "../../../../../lib/billing";
import { originAllowed, sha256, validUuid } from "../../../../../lib/security";
import { validSlug } from "../../../../../lib/slug";

export const runtime = "nodejs";

const METHODS = new Set(["pix", "dinheiro", "cartao"]);

/**
 * Pedido enviado pelo cardápio digital. Não vira pedido direto: entra no painel como "aguardando confirmação"
 * e o estabelecimento aceita ou recusa. O preço vem sempre do cardápio, nunca do navegador.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!originAllowed(req)) return fail("Origem não autorizada", 403);
  const { slug } = await params;
  if (!validSlug(slug)) return fail("Cardápio não encontrado", 404);
  const body = await readJson(req);
  const name = text(body.customer_name, 90), destination = text(body.destination, 240), notes = text(body.notes, 300);
  const phone = customerPhone(body.customer_phone);
  const method = typeof body.payment_method === "string" && METHODS.has(body.payment_method) ? body.payment_method : null;
  const changeFor = method === "dinheiro" && body.change_for != null && body.change_for !== "" ? money(body.change_for) : null;
  if (name.length < 2) return fail("Informe seu nome");
  if (!phone) return fail("Informe seu WhatsApp com DDD");
  if (destination.length < 5) return fail("Informe o endereço de entrega");

  const wanted = new Map<string, number>();
  for (const item of Array.isArray(body.items) ? body.items.slice(0, 40) : []) {
    const id = (item as { id?: unknown })?.id, qty = Math.floor(Number((item as { qty?: unknown })?.qty));
    if (validUuid(id) && qty >= 1 && qty <= 50) wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  if (!wanted.size) return fail("Escolha pelo menos um item");

  const sql = db();
  const rows = await sql.query(
    `SELECT e.id,${billingColumns},
       (SELECT u.email FROM establishment_users u WHERE u.establishment_id=e.id AND u.role='owner' ORDER BY u.created_at LIMIT 1) AS owner_email
     FROM establishments e WHERE e.slug=$1 AND e.menu_enabled=true LIMIT 1`, [slug]);
  const est = rows[0];
  if (!est || !accessFor(est as never, String(est.owner_email || "")).active) return fail("Cardápio não encontrado", 404);

  // Limites contra abuso: por IP, por telefone e por estabelecimento.
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const ipHash = ip ? await sha256("menu-order:" + ip) : null;
  const [limits] = await sql.query(
    `SELECT (SELECT count(*)::int FROM menu_orders WHERE $2::text IS NOT NULL AND ip_hash=$2 AND created_at>now()-interval '10 minutes') AS by_ip,
       (SELECT count(*)::int FROM menu_orders WHERE establishment_id=$1 AND customer_phone=$3 AND status='pending') AS by_phone,
       (SELECT count(*)::int FROM menu_orders WHERE establishment_id=$1 AND status='pending' AND created_at>now()-interval '1 day') AS pending`,
    [est.id, ipHash, phone]);
  if (limits.by_ip >= 5 || limits.by_phone >= 3 || limits.pending >= 100)
    return fail("Você já enviou pedidos agora há pouco. Aguarde a loja confirmar ou chame pelo WhatsApp.", 429);

  const products = await sql.query(
    "SELECT id,name,price::float8 AS price FROM menu_products WHERE establishment_id=$1 AND available=true AND id=ANY($2::uuid[])",
    [est.id, [...wanted.keys()]]);
  if (products.length !== wanted.size) return fail("Algum item saiu do cardápio. Atualize a página e tente de novo.", 409);
  const items = products.map(p => ({ id: String(p.id), name: String(p.name), price: Number(p.price), qty: wanted.get(String(p.id))! }));
  const total = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 100) / 100;

  const [created] = await sql.query(
    `INSERT INTO menu_orders(establishment_id,customer_name,customer_phone,destination,notes,items,total,payment_method,change_for,ip_hash)
     VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10) RETURNING id`,
    [est.id, name, phone, destination, notes || null, JSON.stringify(items), total, method, changeFor, ipHash]);
  return ok({ id: created.id, code: String(created.id).slice(0, 6).toUpperCase(), total, items }, 201);
}
