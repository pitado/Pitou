import { db } from "../../../../lib/db";
import { digits, fail, money, ok, readJson, text } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { hashToken, randomToken } from "../../../../lib/security";
import { pricing } from "../../../pricing";
import { vehicles } from "../../../../lib/orders";

export const runtime = "nodejs";

const TODAY = "date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'";

// Desempenho e repasse de cada entregador: hoje, últimos 7 dias, a pagar e entregas em andamento.
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const sql = db();
    const eid = establishment.id;
    const [stats, current] = await Promise.all([
      sql.query(
        `SELECT c.id,
           count(o.id) FILTER (WHERE o.status='delivered' AND o.delivered_at>=${TODAY})::int AS today_delivered,
           round(avg(extract(epoch FROM o.delivered_at-o.created_at)/60) FILTER (WHERE o.status='delivered' AND o.delivered_at>=${TODAY}))::int AS today_avg_minutes,
           coalesce(sum(o.total_amount) FILTER (WHERE o.status='delivered' AND o.delivered_at>=${TODAY}),0)::float8 AS today_revenue,
           count(o.id) FILTER (WHERE o.status='delivered' AND o.delivered_at>=now()-interval '7 days')::int AS week_delivered,
           count(o.id) FILTER (WHERE o.status='cancelled' AND o.cancelled_at>=now()-interval '7 days')::int AS week_cancelled,
           round(avg(extract(epoch FROM o.delivered_at-o.created_at)/60) FILTER (WHERE o.status='delivered' AND o.delivered_at>=now()-interval '7 days'))::int AS week_avg_minutes,
           count(o.id) FILTER (WHERE o.status='delivered' AND o.delivered_at>=now()-interval '7 days'
             AND o.delivered_at-o.created_at<=make_interval(mins=>e.delivery_target_minutes))::int AS week_on_time,
           count(o.id) FILTER (WHERE o.status='delivered' AND o.delivered_at>=now()-interval '7 days'
             AND EXISTS(SELECT 1 FROM delivery_updates du WHERE du.order_id=o.id AND du.status='code_verified'))::int AS week_verified,
           count(o.id) FILTER (WHERE o.status='delivered' AND o.payout_id IS NULL)::int AS unpaid_deliveries,
           coalesce(sum(o.courier_fee) FILTER (WHERE o.status='delivered' AND o.payout_id IS NULL),0)::float8 AS unpaid_amount,
           min(o.delivered_at) FILTER (WHERE o.status='delivered' AND o.payout_id IS NULL) AS unpaid_since,
           (SELECT max(p.created_at) FROM courier_payouts p WHERE p.courier_id=c.id) AS last_payout_at
         FROM couriers c JOIN establishments e ON e.id=c.establishment_id
         LEFT JOIN orders o ON o.courier_id=c.id AND o.demo_session_id IS NULL
         WHERE c.establishment_id=$1 AND c.demo_session_id IS NULL GROUP BY c.id`, [eid]),
      sql.query(
        `SELECT o.id,o.number,o.customer_name,o.destination,o.status,o.created_at,o.courier_id
         FROM orders o WHERE o.establishment_id=$1 AND o.demo_session_id IS NULL AND o.courier_id IS NOT NULL
           AND o.status IN ('preparing','on_route','arrived') ORDER BY o.created_at`, [eid]),
    ]);
    return ok({ stats, current });
  }, { permission: "manage" });
}

export async function POST(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const body = await readJson(req);
    const name = text(body.name, 80), phone = digits(body.phone);
    if (name.length < 2) return fail("Informe o nome do entregador");
    const vehicle = vehicles.includes(String(body.vehicle_type)) ? String(body.vehicle_type) : "moto";
    const fee = body.fee_per_delivery == null || body.fee_per_delivery === "" ? 0 : money(body.fee_per_delivery);
    if (fee === null || fee > 1000) return fail("Valor por entrega inválido");
    const sql = db();
    const token = randomToken();
    // Cria o entregador só se ainda houver vaga no plano (5 incluídos + adicionais contratados).
    // Lock the establishment in a separate statement so the next statement sees committed concurrent inserts.
    const tokenHash = await hashToken(token);
    const [, rows] = await sql.transaction([
      sql.query("SELECT id FROM establishments WHERE id=$1 FOR UPDATE", [establishment.id]),
      sql.query(
        `WITH created AS (
           INSERT INTO couriers(establishment_id,name,phone,vehicle_type,fee_per_delivery)
           SELECT e.id,$2,$3,$5,$6 FROM establishments e
           WHERE e.id=$1 AND (SELECT count(*) FROM couriers c WHERE c.establishment_id=e.id AND c.active AND c.demo_session_id IS NULL) < $4+e.extra_couriers
           RETURNING id,name
         ), token_created AS (
           INSERT INTO courier_access_tokens(courier_id,token_hash) SELECT id,$7 FROM created
         ) SELECT id,name FROM created`,
        [establishment.id, name, phone || null, pricing.includedCouriers, vehicle, fee, tokenHash])
    ]);
    if (!rows.length) return fail("Você já usa todas as vagas de entregador do plano.", 409, { code: "courier_limit" });
    return ok({ courier: rows[0], courier_url: new URL("/entregador/" + token, req.url).toString() }, 201);
  }, { permission: "manage" });
}
