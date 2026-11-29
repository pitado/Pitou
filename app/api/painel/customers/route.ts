import { db } from "../../../../lib/db";
import { customerPhone } from "../../../../lib/cashback";
import { fail, ok, text } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { can } from "../../../../lib/roles";

export const runtime = "nodejs";

// Clientes e saldo de cashback. ?phone= devolve um cliente exato (usado ao criar pedido); ?suggest= dá sugestões
// rápidas para o formulário de pedido; ?q= busca por nome ou telefone na aba Clientes.
const LAST_ORDER = `LEFT JOIN LATERAL (
    SELECT destination,destination_latitude::float8 AS lat,destination_longitude::float8 AS lng,created_at FROM orders
    WHERE customer_id=c.id AND establishment_id=c.establishment_id AND demo_session_id IS NULL AND status<>'cancelled'
    ORDER BY created_at DESC LIMIT 1) lo ON true`;
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment, user }) => {
    const url = new URL(req.url);
    const sql = db();
    const phone = customerPhone(url.searchParams.get("phone"));
    if (url.searchParams.has("phone")) {
      if (!phone) return ok({ customer: null });
      const rows = await sql.query(
        `SELECT c.id,c.name,c.phone,c.cashback_balance::float8 AS cashback_balance,
           (SELECT count(*)::int FROM orders o WHERE o.customer_id=c.id AND o.status='delivered') AS orders,
           lo.destination AS last_destination,lo.lat AS last_latitude,lo.lng AS last_longitude,lo.created_at AS last_order_at
         FROM customers c ${LAST_ORDER} WHERE c.establishment_id=$1 AND c.phone=$2`, [establishment.id, phone]);
      return ok({ customer: rows[0] || null });
    }
    if (url.searchParams.has("suggest")) {
      const q = text(url.searchParams.get("suggest"), 60);
      const digits = q.replace(/\D/g, "");
      if (q.length < 2) return ok({ customers: [] });
      const rows = await sql.query(
        `SELECT c.id,c.name,c.phone,c.cashback_balance::float8 AS cashback_balance,
           lo.destination AS last_destination,lo.lat AS last_latitude,lo.lng AS last_longitude
         FROM customers c ${LAST_ORDER}
         WHERE c.establishment_id=$1 AND (c.name ILIKE $2 OR c.name ILIKE $3 OR (length($4)>=3 AND c.phone LIKE '%'||$4||'%'))
         ORDER BY c.updated_at DESC LIMIT 6`,
        [establishment.id, q.replace(/[%_\\]/g, "") + "%", "% " + q.replace(/[%_\\]/g, "") + "%", digits]);
      return ok({ customers: rows });
    }
    if (!can(user.role, "manage")) return fail("Seu acesso não permite ver a lista de clientes.", 403, { code: "forbidden" });
    const q = text(url.searchParams.get("q"), 60);
    const like = "%" + q.replace(/[%_\\]/g, "") + "%";
    const num = customerPhone(q) || q.replace(/\D/g, "");
    const [customers, totals] = await Promise.all([
      sql.query(
        `SELECT c.id,c.name,c.phone,c.cashback_balance::float8 AS cashback_balance,c.created_at,
           count(o.id) FILTER (WHERE o.status='delivered')::int AS orders,
           coalesce(sum(o.total_amount-o.cashback_used) FILTER (WHERE o.status='delivered'),0)::float8 AS spent,
           max(o.created_at) AS last_order_at
         FROM customers c LEFT JOIN orders o ON o.customer_id=c.id AND o.establishment_id=c.establishment_id AND o.demo_session_id IS NULL
         WHERE c.establishment_id=$1 AND ($2='' OR c.name ILIKE $3 OR ($4<>'' AND c.phone LIKE '%'||$4||'%'))
         GROUP BY c.id ORDER BY max(o.created_at) DESC NULLS LAST LIMIT 100`, [establishment.id, q, like, num]),
      sql.query(
        `SELECT count(*)::int AS customers,coalesce(sum(cashback_balance),0)::float8 AS balance,
           (SELECT coalesce(sum(amount),0)::float8 FROM cashback_entries WHERE establishment_id=$1 AND kind='earn') AS earned,
           (SELECT coalesce(-sum(amount),0)::float8 FROM cashback_entries WHERE establishment_id=$1 AND kind IN ('redeem','refund')) AS redeemed
         FROM customers WHERE establishment_id=$1`, [establishment.id]),
    ]);
    return ok({ customers, totals: totals[0] });
  });
}
