import { db } from "../../../../../lib/db";
import { fail, ok, readJson, text } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { createPreapproval, friendlyMercadoPagoError, MercadoPagoError, monthlyAmount, publicBase } from "../../../../../lib/billing";
import { pricing } from "../../../../pricing";

export const runtime = "nodejs";
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// Cria a assinatura no Mercado Pago e devolve o link de pagamento (init_point).
// O acesso só é liberado quando o Mercado Pago confirmar (webhook ou /sync), nunca aqui.
export async function POST(req: Request) {
  return withAccount(req, async ({ establishment, user }) => {
    if (user.role !== "owner") return fail("Só o dono da conta pode gerenciar pagamentos.", 403);
    const body = await readJson(req);
    const payerEmail = (text(body.payer_email, 160) || user.email).toLowerCase();
    if (!emailOk(payerEmail)) return fail("Informe o e-mail da sua conta Mercado Pago");
    const sql = db();
    const rows = await sql.query("SELECT name,extra_couriers,menu_enabled,subscription_status,billing_method,mp_preapproval_id FROM establishments WHERE id=$1", [establishment.id]);
    const e = rows[0];
    if (e.subscription_status === "authorized") return fail("Sua assinatura já está ativa.", 409, { code: "already_active" });
    if (["pending","paused"].includes(String(e.subscription_status))) return fail("Cancele ou verifique a assinatura pendente antes de criar outra.",409);

    let extra = Number(e.extra_couriers), menu = Boolean(e.menu_enabled);
    if ("extra_couriers" in body) {
      extra = Number(body.extra_couriers);
      if (!Number.isInteger(extra) || extra < 0 || extra > 500) return fail("Quantidade de entregadores adicionais inválida");
      const active = await sql.query("SELECT count(*)::int AS n FROM couriers WHERE establishment_id=$1 AND active AND demo_session_id IS NULL", [establishment.id]);
      if (Number(active[0].n) > pricing.includedCouriers + extra)
        return fail(`Você tem ${active[0].n} entregadores ativos. Escolha pelo menos ${Number(active[0].n) - pricing.includedCouriers} adicionais.`, 409);
    }
    if ("menu_enabled" in body) menu = Boolean(body.menu_enabled);
    const amount = monthlyAmount(extra, menu);

    const claim=await sql.query(`UPDATE establishments e SET billing_method='card',subscription_status='card_creating',mp_preapproval_id=NULL
      WHERE e.id=$1 AND coalesce(e.subscription_status,'') NOT IN ('authorized','pending','paused','pix_pending')
        AND NOT (coalesce(e.billing_method,'')='pix' AND coalesce(e.paid_until>now(),false))
        AND NOT EXISTS(SELECT 1 FROM billing_pix b WHERE b.establishment_id=e.id AND b.status IN ('creating','pending'))
      RETURNING e.id`,[establishment.id]);
    if (!claim.length) return fail("Existe um Pix pendente ou um período pago por Pix. Aguarde o vencimento.",409);
    try {
      const pre = await createPreapproval({
        establishmentId: establishment.id, establishmentName: String(e.name), payerEmail, amount,
        backUrl: publicBase(req) + "/painel?assinatura=retorno",
      });
      if (!pre.init_point) return fail("O Mercado Pago não devolveu o link de pagamento. Tente novamente.", 502);
      await sql.query(
        `UPDATE establishments SET extra_couriers=$2,menu_enabled=$3,mp_preapproval_id=$4,subscription_status=$5,
           subscription_amount=$6,subscription_payer_email=$7,subscription_updated_at=now(),updated_at=now() WHERE id=$1`,
        [establishment.id, extra, menu, pre.id, pre.status || "pending", amount, payerEmail]);
      await sql.query("INSERT INTO billing_events(establishment_id,topic,resource_id,status) VALUES($1,'created',$2,$3)", [establishment.id, pre.id, pre.status || "pending"]);
      return ok({ init_point: pre.init_point, amount }, 201);
    } catch (err) {
      if (err instanceof MercadoPagoError) {
        if ([400,401,403,422].includes(err.status)) await sql.query("UPDATE establishments SET subscription_status=$2,billing_method=$3,mp_preapproval_id=$4 WHERE id=$1 AND subscription_status='card_creating'",[establishment.id,e.subscription_status || null,e.billing_method||null,e.mp_preapproval_id||null]);
        return fail(friendlyMercadoPagoError(err), err.status === 503 ? 503 : 502);
      }
      throw err;
    }
  }, { allowUnpaid: true, permission: "owner" });
}
