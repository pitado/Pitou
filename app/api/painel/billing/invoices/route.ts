import { db } from "../../../../../lib/db";
import { ok } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { mp } from "../../../../../lib/billing";

export const runtime = "nodejs";

type AuthorizedPayment = {
  id: number | string; status?: string; transaction_amount?: number; date_created?: string; debit_date?: string;
  payment?: { id?: number | string; status?: string };
};
export type Invoice = { id: string; method: "pix" | "card"; amount: number; status: string; date: string; coveredUntil: string | null };

const cardStatus = (p: AuthorizedPayment) => {
  const s = p.payment?.status || p.status || "";
  return s === "approved" || s === "processed" ? "paid" : s === "refunded" || s === "charged_back" ? "refunded"
    : s === "rejected" || s === "cancelled" ? "failed" : "pending";
};

// Faturas: mensalidades Pix registradas no Pitou e cobranças do cartão lidas do Mercado Pago.
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const sql = db();
    const [pix, est] = await Promise.all([
      sql.query(`SELECT id,amount::float8 AS amount,status,created_at,applied_at,covered_until FROM billing_pix
        WHERE establishment_id=$1 AND status IN ('pending','approved','refunded') ORDER BY created_at DESC LIMIT 36`, [establishment.id]),
      sql.query("SELECT mp_preapproval_id FROM establishments WHERE id=$1", [establishment.id]),
    ]);
    const invoices: Invoice[] = pix.map(p => ({
      id: String(p.id), method: "pix", amount: Number(p.amount),
      status: p.status === "approved" ? "paid" : p.status === "refunded" ? "refunded" : "pending",
      date: new Date(p.applied_at || p.created_at).toISOString(), coveredUntil: p.covered_until ? new Date(p.covered_until).toISOString() : null,
    }));
    let cardError = false;
    const preId = est[0]?.mp_preapproval_id;
    if (preId) {
      try {
        const r = await mp<{ results?: AuthorizedPayment[] }>(`/authorized_payments/search?preapproval_id=${encodeURIComponent(String(preId))}&limit=36`);
        for (const p of r.results || []) invoices.push({
          id: String(p.id), method: "card", amount: Number(p.transaction_amount) || 0, status: cardStatus(p),
          date: new Date(p.debit_date || p.date_created || Date.now()).toISOString(), coveredUntil: null,
        });
      } catch (err) {
        console.error("faturas cartão", err instanceof Error ? err.message : "erro");
        cardError = true;
      }
    }
    invoices.sort((a, b) => b.date.localeCompare(a.date));
    return ok({ invoices: invoices.slice(0, 36), cardError });
  }, { permission: "owner", allowUnpaid: true });
}
