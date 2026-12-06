import { db } from "../../../../../lib/db";
import { digits, fail, money, ok, readJson, text } from "../../../../../lib/http";
import { vehicles } from "../../../../../lib/orders";
import { withAccount } from "../../../../../lib/panel";
import { hashToken, randomToken, validUuid } from "../../../../../lib/security";
import { pricing } from "../../../../pricing";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

// Detalhe do entregador: acertos já feitos e últimas entregas.
export async function GET(req: Request, { params }: Context) {
  return withAccount(req, async ({ establishment }) => {
    const id = (await params).id;
    if (!validUuid(id)) return fail("Entregador inválido");
    const sql = db();
    const found = await sql.query("SELECT 1 FROM couriers WHERE id=$1 AND establishment_id=$2 AND demo_session_id IS NULL", [id, establishment.id]);
    if (!found.length) return fail("Entregador não encontrado", 404);
    const [payouts, recent] = await Promise.all([
      sql.query("SELECT id,amount::float8 AS amount,deliveries,created_at FROM courier_payouts WHERE courier_id=$1 ORDER BY created_at DESC LIMIT 20", [id]),
      sql.query(`SELECT id,number,customer_name,destination,status,created_at,delivered_at,courier_fee::float8 AS courier_fee,payout_id IS NOT NULL AS paid,
          CASE WHEN delivered_at IS NOT NULL THEN round(extract(epoch FROM delivered_at-created_at)/60)::int END AS minutes
        FROM orders WHERE courier_id=$1 AND establishment_id=$2 AND demo_session_id IS NULL AND status IN ('delivered','cancelled')
        ORDER BY created_at DESC LIMIT 15`, [id, establishment.id]),
    ]);
    return ok({ payouts, recent });
  }, { permission: "manage" });
}

export async function PATCH(req: Request, { params }: Context) {
  return withAccount(req, async ({ establishment }) => {
    const id = (await params).id;
    if (!validUuid(id)) return fail("Entregador inválido");
    const body = await readJson(req);
    const sql = db();
    const eid = establishment.id;
    const found = await sql.query("SELECT id,active,phone FROM couriers WHERE id=$1 AND establishment_id=$2 AND demo_session_id IS NULL", [id, eid]);
    if (!found.length) return fail("Entregador não encontrado", 404);
    if (body.action === "app_code") {
      // Código de 6 dígitos para o entregador entrar no app Pitou com o telefone dele (vale 24 h, uma vez).
      if (!found[0].active) return fail("Reative o entregador antes de gerar o código", 409);
      const phone = digits(found[0].phone);
      if (phone.length < 10) return fail("Cadastre o telefone do entregador (com DDD) antes de gerar o código", 409);
      const n = new Uint32Array(1); crypto.getRandomValues(n);
      const code = String(n[0] % 1000000).padStart(6, "0");
      await sql.query("UPDATE couriers SET app_code_hash=$1,app_code_expires_at=now()+interval '24 hours' WHERE id=$2",
        [await hashToken(id + ":" + code), id]);
      return ok({ code, phone });
    }

    if (body.action === "edit") {
      const name = text(body.name, 80), phone = digits(body.phone);
      if (name.length < 2) return fail("Informe o nome do entregador");
      const vehicle = vehicles.includes(String(body.vehicle_type)) ? String(body.vehicle_type) : null;
      const fee = body.fee_per_delivery == null || body.fee_per_delivery === "" ? null : money(body.fee_per_delivery);
      if (body.fee_per_delivery != null && body.fee_per_delivery !== "" && (fee === null || fee > 1000)) return fail("Valor por entrega inválido");
      await sql.query("UPDATE couriers SET name=$1,phone=$2,vehicle_type=coalesce($4,vehicle_type),fee_per_delivery=coalesce($5,fee_per_delivery) WHERE id=$3",
        [name, phone || null, id, vehicle, fee]);
      return ok({ ok: true });
    }
    if (body.action === "new_link") {
      if (!found[0].active) return fail("Reative o entregador antes de gerar o link", 409);
      const token = randomToken();
      await sql.query(
        `INSERT INTO courier_access_tokens(courier_id,token_hash,revoked_at) VALUES($1,$2,NULL)
         ON CONFLICT(courier_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=now(),revoked_at=NULL`, [id, await hashToken(token)]);
      return ok({ courier_url: new URL("/entregador/" + token, req.url).toString() });
    }
    if (body.action === "settle") {
      // Paga de uma vez todas as entregas concluídas ainda não pagas (até o momento em que a tela foi carregada, se informado).
      const until = typeof body.until === "string" && !Number.isNaN(Date.parse(body.until)) ? body.until : new Date().toISOString();
      const rows = await sql.query(
        `WITH due AS (
           SELECT id,coalesce(courier_fee,0) AS fee FROM orders
           WHERE courier_id=$1 AND establishment_id=$2 AND status='delivered' AND payout_id IS NULL AND delivered_at<=$3::timestamptz FOR UPDATE),
         p AS (
           INSERT INTO courier_payouts(establishment_id,courier_id,amount,deliveries)
           SELECT $2,$1,sum(fee),count(*) FROM due HAVING count(*)>0 RETURNING id,amount::float8 AS amount,deliveries),
         u AS (UPDATE orders SET payout_id=p.id FROM p WHERE orders.id IN (SELECT id FROM due) RETURNING orders.id)
         SELECT p.*,(SELECT count(*) FROM u)::int AS marked FROM p`, [id, eid, until]);
      if (!rows.length) return fail("Nenhuma entrega pendente de pagamento", 409);
      return ok({ payout: rows[0] });
    }
    if (body.action === "revoke_link") {
      await sql.query("UPDATE courier_access_tokens SET revoked_at=now() WHERE courier_id=$1", [id]);
      return ok({ ok: true });
    }
    if (body.action === "deactivate") {
      const busy = await sql.query("SELECT 1 FROM orders WHERE courier_id=$1 AND status IN ('on_route','arrived') LIMIT 1", [id]);
      if (busy.length) return fail("Este entregador está com uma entrega em rota. Conclua antes de desativar.", 409);
      await sql.query("UPDATE orders SET courier_id=NULL,updated_at=now() WHERE courier_id=$1 AND status='preparing'", [id]);
      await sql.query("UPDATE couriers SET active=false WHERE id=$1", [id]);
      await sql.query("UPDATE courier_access_tokens SET revoked_at=now() WHERE courier_id=$1", [id]);
      return ok({ ok: true });
    }
    if (body.action === "activate") {
      const [, rows] = await sql.transaction([
        sql.query("SELECT id FROM establishments WHERE id=$1 FOR UPDATE", [eid]),
        sql.query(
          `UPDATE couriers SET active=true WHERE id=$1 AND establishment_id=$2 AND demo_session_id IS NULL AND
             (active OR (SELECT count(*) FROM couriers c WHERE c.establishment_id=$2 AND c.active AND c.demo_session_id IS NULL)
             < $3+(SELECT extra_couriers FROM establishments WHERE id=$2)) RETURNING id`, [id, eid, pricing.includedCouriers])
      ], { isolationLevel: "ReadCommitted" });
      if (!rows.length) return fail("Você já usa todas as vagas de entregador do plano.", 409, { code: "courier_limit" });
      return ok({ ok: true });
    }
    return fail("Ação desconhecida");
  }, { permission: "manage" });
}
