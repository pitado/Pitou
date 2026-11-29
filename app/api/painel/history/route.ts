import { db } from "../../../../lib/db";
import { fail, ok, privateHeaders, text } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { validUuid } from "../../../../lib/security";
import { paymentLabel } from "../../../../lib/payment";

export const runtime = "nodejs";
const day = (v: string | null) => v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
const TZ = "America/Sao_Paulo";

/**
 * Histórico de entregas finalizadas, filtrado por período (datas no fuso de Brasília), status, entregador, pagamento e busca.
 * ?format=csv baixa a planilha completa do filtro (até 10 mil linhas), pronta para abrir no Excel.
 */
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const url = new URL(req.url);
    const from = day(url.searchParams.get("from")), to = day(url.searchParams.get("to"));
    const status = url.searchParams.get("status");
    const courier = url.searchParams.get("courier");
    const payment = url.searchParams.get("payment");
    const q = text(url.searchParams.get("q"), 60);
    const csv = url.searchParams.get("format") === "csv";
    const page = Math.max(0, Math.min(200, Number(url.searchParams.get("page")) || 0));
    if (status && !["delivered", "cancelled"].includes(status)) return fail("Status inválido");
    if (courier && courier !== "none" && !validUuid(courier)) return fail("Entregador inválido");
    if (payment && !["pix", "dinheiro", "cartao", "pago", "none"].includes(payment)) return fail("Pagamento inválido");
    const where = ["o.establishment_id=$1", "o.demo_session_id IS NULL", "o.status IN ('delivered','cancelled')"];
    const args: unknown[] = [establishment.id];
    const add = (clause: string, value: unknown) => { args.push(value); where.push(clause.replace("?", "$" + args.length)); };
    if (from) add(`o.created_at>=(?::date::timestamp AT TIME ZONE '${TZ}')`, from);
    if (to) add(`o.created_at<((?::date+1)::timestamp AT TIME ZONE '${TZ}')`, to);
    if (status) add("o.status=?", status);
    if (courier === "none") where.push("o.courier_id IS NULL"); else if (courier) add("o.courier_id=?", courier);
    if (payment === "none") where.push("o.payment_method IS NULL"); else if (payment) add("o.payment_method=?", payment);
    if (q) {
      const like = "%" + q.replace(/[%_\\]/g, "") + "%", num = q.replace(/\D/g, "");
      args.push(like);
      const a = args.length;
      let clause = `(o.customer_name ILIKE $${a} OR o.destination ILIKE $${a}`;
      if (num) { args.push("%" + num + "%", num); clause += ` OR o.customer_phone LIKE $${a + 1} OR o.number::text=$${a + 2}`; }
      where.push(clause + ")");
    }
    const filter = where.join(" AND ");
    const sql = db();
    const columns = `o.id,o.number,o.customer_name,o.customer_phone,o.destination,o.status,o.created_at,o.delivered_at,o.cancelled_at,
          c.name AS courier_name,o.total_amount::float8 AS total_amount,o.cashback_used::float8 AS cashback_used,o.cashback_earned::float8 AS cashback_earned,
          o.payment_method,o.delivery_fee::float8 AS delivery_fee,o.courier_fee::float8 AS courier_fee,o.notes,
          CASE WHEN o.delivered_at IS NOT NULL THEN round(extract(epoch FROM o.delivered_at-o.created_at)/60)::int END AS minutes,
          EXISTS(SELECT 1 FROM delivery_updates du WHERE du.order_id=o.id AND du.status='code_verified') AS code_verified`;

    if (csv) {
      const rows = await sql.query(`SELECT ${columns} FROM orders o LEFT JOIN couriers c ON c.id=o.courier_id WHERE ${filter} ORDER BY o.created_at DESC LIMIT 10000`, args);
      return csvResponse(rows, `pitou-entregas-${from || "inicio"}-a-${to || "hoje"}.csv`);
    }

    const target = `make_interval(mins=>(SELECT delivery_target_minutes FROM establishments WHERE id=$1))`;
    const [rows, totals, days, byCourier, hours] = await Promise.all([
      sql.query(`SELECT ${columns} FROM orders o LEFT JOIN couriers c ON c.id=o.courier_id WHERE ${filter}
        ORDER BY o.created_at DESC LIMIT 50 OFFSET ${page * 50}`, args),
      sql.query(`SELECT count(*)::int AS total,count(*) FILTER (WHERE o.status='delivered')::int AS delivered,
          count(*) FILTER (WHERE o.status='cancelled')::int AS cancelled,
          coalesce(sum(o.total_amount) FILTER (WHERE o.status='delivered'),0)::float8 AS revenue,
          coalesce(sum(o.cashback_earned) FILTER (WHERE o.status='delivered'),0)::float8 AS cashback,
          coalesce(sum(o.delivery_fee) FILTER (WHERE o.status='delivered'),0)::float8 AS delivery_fees,
          coalesce(sum(o.courier_fee) FILTER (WHERE o.status='delivered'),0)::float8 AS courier_fees,
          count(*) FILTER (WHERE o.status='delivered' AND o.total_amount IS NOT NULL)::int AS with_value,
          count(*) FILTER (WHERE o.status='delivered' AND o.delivered_at-o.created_at<=${target})::int AS on_time,
          round(avg(extract(epoch FROM o.delivered_at-o.created_at)/60) FILTER (WHERE o.status='delivered'))::int AS avg_minutes
        FROM orders o WHERE ${filter}`, args),
      sql.query(`SELECT to_char(o.created_at AT TIME ZONE '${TZ}','YYYY-MM-DD') AS day,
          count(*) FILTER (WHERE o.status='delivered')::int AS delivered,count(*) FILTER (WHERE o.status='cancelled')::int AS cancelled,
          coalesce(sum(o.total_amount) FILTER (WHERE o.status='delivered'),0)::float8 AS revenue
        FROM orders o WHERE ${filter} GROUP BY 1 ORDER BY 1 DESC LIMIT 92`, args),
      sql.query(`SELECT c.id,coalesce(c.name,'Sem entregador') AS name,
          count(*) FILTER (WHERE o.status='delivered')::int AS delivered,count(*) FILTER (WHERE o.status='cancelled')::int AS cancelled,
          round(avg(extract(epoch FROM o.delivered_at-o.created_at)/60) FILTER (WHERE o.status='delivered'))::int AS avg_minutes,
          count(*) FILTER (WHERE o.status='delivered' AND o.delivered_at-o.created_at<=${target})::int AS on_time,
          coalesce(sum(o.total_amount) FILTER (WHERE o.status='delivered'),0)::float8 AS revenue,
          coalesce(sum(o.courier_fee) FILTER (WHERE o.status='delivered'),0)::float8 AS courier_fees
        FROM orders o LEFT JOIN couriers c ON c.id=o.courier_id WHERE ${filter}
        GROUP BY c.id,c.name ORDER BY 3 DESC,2 LIMIT 100`, args),
      sql.query(`SELECT extract(hour FROM o.created_at AT TIME ZONE '${TZ}')::int AS hour,count(*)::int AS orders
        FROM orders o WHERE ${filter} GROUP BY 1 ORDER BY 1`, args),
    ]);
    return ok({ orders: rows, totals: totals[0], days: days.reverse(), byCourier, hours, page, hasMore: rows.length === 50 });
  });
}

const statusName: Record<string, string> = { delivered: "Entregue", cancelled: "Cancelado" };
const fmtDate = (v: unknown) => v ? new Date(String(v)).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "") : "";
const fmtMoney = (v: unknown) => v == null ? "" : Number(v).toFixed(2).replace(".", ",");

function csvResponse(rows: Record<string, unknown>[], filename: string) {
  const header = ["Nº", "Data", "Situação", "Cliente", "Telefone", "Endereço", "Entregador", "Tempo (min)", "Valor", "Taxa de entrega", "Cashback usado", "Cashback gerado", "Pagamento", "Repasse entregador", "Código confirmado", "Observações"];
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas no Excel
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header, ...rows.map(r => [
    r.number, fmtDate(r.created_at), statusName[String(r.status)] || r.status, r.customer_name, r.customer_phone, r.destination, r.courier_name,
    r.minutes, fmtMoney(r.total_amount), fmtMoney(r.delivery_fee), fmtMoney(Number(r.cashback_used) || null), fmtMoney(Number(r.cashback_earned) || null),
    r.payment_method ? paymentLabel[String(r.payment_method)] : "", fmtMoney(r.courier_fee), r.code_verified ? "Sim" : "Não", r.notes,
  ])].map(l => l.map(cell).join(";"));
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { ...privateHeaders, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"` },
  });
}
