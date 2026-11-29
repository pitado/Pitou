import { db } from "../../../../../lib/db";
import { fail, ok, readJson, text } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { MercadoPagoError, monthlyAmount, publicBase, mercadoPagoConfigured } from "../../../../../lib/billing";
import { cancelPixPayment, createPixPayment, getPixPayment, latestPix, matchesPix, publicPix, syncPix, type PixInvoice } from "../../../../../lib/pix";
import { pricing } from "../../../../pricing";

export const runtime = "nodejs";
export async function POST(req: Request) {
  return withAccount(req, async ({ establishment, user, access }) => {
    if (user.role!=="owner") return fail("Só o dono da conta pode gerenciar pagamentos.",403);
    const body=await readJson(req), eid=establishment.id, sql=db();
    let i=await latestPix(eid);
    if (body.action==="cancel") {
      // O ID precisa ser o Pix exibido ao dono, nunca uma cobrança mais nova.
      if (!i || body.invoice_id!==i.id) return fail("A cobrança mudou. Atualize o painel antes de cancelar.",409);
      if (i.status==="cancelled" || i.status==="rejected") return ok({pix:publicPix(i)});
      if (i.status==="approved" || i.status==="refunded" || i.applied_at) return fail("Este pagamento já foi processado e não pode ser cancelado por aqui.",409);
      if (!i.provider_id) return fail("O Pix ainda está em criação. Repita a geração com os mesmos dados e aguarde a confirmação antes de cancelar.",409);
      const providerId=i.provider_id;
      try {
        let payment=await getPixPayment(providerId);
        if (!matchesPix(i,payment)) return fail("Não foi possível confirmar a identidade da cobrança.",409);
        if (["pending","in_process"].includes(payment.status)) {
          try { await cancelPixPayment(providerId); }
          catch (err) { if (!(err instanceof MercadoPagoError)) throw err; }
          // Não confia só no PUT: consulta novamente para confirmar o estado final.
          payment=await getPixPayment(providerId);
        }
        if (!matchesPix(i,payment)) return fail("Não foi possível confirmar a identidade da cobrança.",409);
        const updated=await syncPix(payment);
        if (!updated || updated.id!==i.id) return fail("Não foi possível confirmar o cancelamento.",502);
        if (["cancelled","rejected"].includes(updated.status) && ["cancelled","rejected"].includes(payment.status))
          return ok({pix:publicPix(updated)});
        if (updated.status==="approved") return fail("O Pix já foi pago. Nenhuma outra cobrança será gerada.",409);
        return fail("O Mercado Pago ainda não confirmou o cancelamento. Aguarde ou tente novamente.",409);
      } catch (err) {
        if (err instanceof MercadoPagoError) return fail("Não foi possível confirmar o cancelamento no Mercado Pago.",502);
        throw err;
      }
    }
    if (body.action==="verify") {
      if (!i) return ok({pix:null});
      if (!i.provider_id) return ok({pix:publicPix(i)});
      const p=await getPixPayment(i.provider_id);
      if (!matchesPix(i,p)) return fail("Não foi possível confirmar a identidade da cobrança.",409);
      const updated=await syncPix(p);
      return ok({pix:publicPix(updated||i,p)});
    }
    if (!mercadoPagoConfigured()) return fail("Pagamento ainda não configurado.",503);
    if (access.reason==="admin" || access.reason==="exempt") return fail("Esta conta não precisa pagar.",409);
    if (i?.status==="pending" && i.provider_id) {
      const p=await getPixPayment(i.provider_id);
      i=await syncPix(p) || i;
      if (i.status==="pending" || i.status==="approved") return ok({pix:publicPix(i,p)});
    }
    const payer=(text(body.payer_email,160)||user.email).toLowerCase();
    const document=typeof body.document==="string"?body.document.replace(/\D/g,""):"";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(payer)) return fail("Informe um e-mail válido.");
    if (!/^(\d{11}|\d{14})$/.test(document) || /^(\d)\1+$/.test(document)) return fail("Informe um CPF ou CNPJ válido.");
    const extra=Number(body.extra_couriers), menu=body.menu_enabled===true;
    if (!Number.isInteger(extra)||extra<0||extra>500) return fail("Quantidade de entregadores inválida.");
    const amount=monthlyAmount(extra,menu);
    if (i?.status==="creating") {
      if (Number(i.amount)!==amount || i.extra_couriers!==extra || i.menu_enabled!==menu || i.payer_email!==payer)
        return fail("Existe um Pix em criação. Repita os dados do pagamento anterior.",409);
    } else {
      const rows=await sql.query(`WITH claim AS (
        UPDATE establishments e SET billing_method='pix',subscription_status='pix_pending',subscription_updated_at=now()
        WHERE e.id=$1 AND (e.paid_until IS NULL OR e.paid_until<=now())
          AND (e.billing_method='pix' OR ((e.mp_preapproval_id IS NULL OR e.subscription_status='cancelled') AND coalesce(e.subscription_status,'') NOT IN ('authorized','pending','paused','card_creating')))
          AND NOT EXISTS(SELECT 1 FROM billing_pix b WHERE b.establishment_id=e.id AND b.status IN ('creating','pending'))
          AND (SELECT count(*) FROM couriers c WHERE c.establishment_id=e.id AND c.active AND c.demo_session_id IS NULL)<=$2+${pricing.includedCouriers}
        RETURNING e.id
      ) INSERT INTO billing_pix(establishment_id,amount,extra_couriers,menu_enabled,payer_email,expires_at)
      SELECT id,$3,$2,$4,$5,now()+interval '2 hours' FROM claim
      ON CONFLICT DO NOTHING RETURNING *`,[eid,extra,amount,menu,payer]);
      if (!rows.length) return fail("Já existe um período pago, uma assinatura por cartão ou uma cobrança pendente. Confira o plano e cancele a assinatura anterior se necessário.",409);
      i=rows[0] as PixInvoice;
    }
    try {
      const p=await createPixPayment(i,document,publicBase(req)+"/api/billing/webhook?source_news=webhooks");
      const updated=await syncPix(p);
      if (!updated) return fail("Não foi possível identificar o pagamento. Verifique novamente.",502);
      return ok({pix:publicPix(updated,p)},201);
    } catch (err) {
      // Erros ambíguos mantêm o mesmo identificador para repetir sem duplicar a cobrança.
      if (err instanceof MercadoPagoError && [400,401,403,422].includes(err.status)) {
        await sql.query(`WITH rejected AS (UPDATE billing_pix SET status='rejected' WHERE id=$1 AND status='creating' AND provider_id IS NULL RETURNING establishment_id)
          UPDATE establishments e SET subscription_status='pix_rejected' FROM rejected r WHERE e.id=r.establishment_id AND e.billing_method='pix'`,[i.id]);
        return fail("O Mercado Pago recusou a geração do Pix. Confira o CPF/CNPJ e o e-mail.",502);
      }
      return fail("Não foi possível confirmar a criação do Pix. Tente novamente com os mesmos dados.",503);
    }
  },{allowUnpaid:true,permission:"owner"});
}
