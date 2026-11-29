import { db } from "./db";
import { mp } from "./billing";
import { validUuid } from "./security";

export type PixInvoice = {
  id: string; establishment_id: string; amount: string | number; extra_couriers: number;
  menu_enabled: boolean; payer_email: string; status: string; provider_id: string | null;
  expires_at: string; applied_at: string | null; covered_until: string | null;
};
export type PixPayment = {
  id: number | string; status: string; external_reference?: string; payment_method_id?: string;
  currency_id?: string; transaction_amount?: number; transaction_amount_refunded?: number;
  date_of_expiration?: string; point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
};
export const latestPix = async (eid: string) => {
  const rows = await db().query("SELECT * FROM billing_pix WHERE establishment_id=$1 ORDER BY created_at DESC LIMIT 1",[eid]);
  return (rows[0] || null) as PixInvoice | null;
};
export const getPixPayment = (id: string) => mp<PixPayment>("/v1/payments/" + encodeURIComponent(id));
export const cancelPixPayment = (id: string) => mp<PixPayment>("/v1/payments/" + encodeURIComponent(id), { method:"PUT", body:{status:"cancelled"} });
export function matchesPix(i: PixInvoice, p: PixPayment) {
  return p.external_reference==="pitou_pix:"+i.id && /^\d+$/.test(String(p.id)) &&
    (!i.provider_id || i.provider_id===String(p.id)) && p.payment_method_id==="pix" && p.currency_id==="BRL" &&
    Math.round(Number(p.transaction_amount)*100)===Math.round(Number(i.amount)*100);
}
export function createPixPayment(i: PixInvoice, document: string, notificationUrl: string) {
  return mp<PixPayment>("/v1/payments", { idempotencyKey: i.id, body: {
    transaction_amount: Number(i.amount), description: "Mensalidade Pitou", payment_method_id: "pix",
    external_reference: "pitou_pix:" + i.id, date_of_expiration: new Date(i.expires_at).toISOString(),
    notification_url: notificationUrl, payer: { email: i.payer_email, identification: { type: document.length===11?"CPF":"CNPJ", number:document } },
  }});
}
export function publicPix(i: PixInvoice, p?: PixPayment) {
  const qr = i.status==="pending" ? p?.point_of_interaction?.transaction_data : undefined;
  const base64 = qr?.qr_code_base64;
  return { id:i.id, status:i.status, amount:Number(i.amount), expiresAt:i.expires_at,
    coveredUntil:i.covered_until, extraCouriers:i.extra_couriers, menuEnabled:i.menu_enabled, payerEmail:i.payer_email, hasPayment:Boolean(i.provider_id),
    code:typeof qr?.qr_code==="string"?qr.qr_code:null,
    qr:typeof base64==="string" && base64.length<500000 && /^[A-Za-z0-9+/=]+$/.test(base64)?base64:null };
}

/** Só uma leitura autenticada da API do MP pode liberar um mês. Um webhook repetido não estende o prazo. */
export async function syncPix(p: PixPayment) {
  const ref = p.external_reference || "";
  const id = ref.startsWith("pitou_pix:") ? ref.slice(10) : "";
  if (!validUuid(id) || !/^\d+$/.test(String(p.id))) return null;
  const sql = db();
  const rows = await sql.query("SELECT * FROM billing_pix WHERE id=$1",[id]);
  if (!rows.length) return null;
  const i = rows[0] as PixInvoice;
  if (!matchesPix(i,p)) throw new Error("Pix não corresponde à cobrança registrada");
  const reversed = p.status==="refunded" || p.status==="charged_back" || Number(p.transaction_amount_refunded||0)>0;
  if (p.status==="approved" && !reversed) {
    await sql.query(`WITH credited AS (
      UPDATE billing_pix b SET provider_id=$2,status='approved',applied_at=now(),
        covered_until=greatest(now(),coalesce(e.paid_until,now()))+interval '1 month'
      FROM establishments e WHERE b.id=$1 AND e.id=b.establishment_id AND e.billing_method='pix'
        AND b.status IN ('creating','pending') AND b.applied_at IS NULL AND (b.provider_id IS NULL OR b.provider_id=$2)
      RETURNING b.*
    ) UPDATE establishments e SET paid_until=c.covered_until,subscription_status='pix_paid',
      subscription_amount=c.amount,subscription_payer_email=c.payer_email,extra_couriers=c.extra_couriers,
      menu_enabled=c.menu_enabled,subscription_updated_at=now()
    FROM credited c WHERE e.id=c.establishment_id AND e.billing_method='pix'`,[id,String(p.id)]);
  } else if (reversed) {
    await sql.query(`WITH reversed AS (
      UPDATE billing_pix SET provider_id=$2,status='refunded' WHERE id=$1 AND (provider_id IS NULL OR provider_id=$2) AND status<>'refunded' RETURNING *
    ) UPDATE establishments e SET paid_until=least(e.paid_until,now()),subscription_status='pix_refunded',subscription_updated_at=now()
    FROM reversed r WHERE e.id=r.establishment_id AND e.billing_method='pix' AND (r.applied_at IS NULL AND e.subscription_status='pix_pending' OR r.applied_at IS NOT NULL AND e.paid_until=r.covered_until)`,[id,String(p.id)]);
  } else {
    const status = p.status==="cancelled"?"cancelled":p.status==="rejected"?"rejected":"pending";
    await sql.query(`WITH changed AS (
      UPDATE billing_pix SET provider_id=$2,status=$3 WHERE id=$1 AND status IN ('creating','pending') AND (provider_id IS NULL OR provider_id=$2) RETURNING establishment_id
    ) UPDATE establishments e SET subscription_status='pix_'||$3,subscription_updated_at=now()
    FROM changed c WHERE e.id=c.establishment_id AND e.billing_method='pix'`,[id,String(p.id),status]);
  }
  const updated=await sql.query("SELECT * FROM billing_pix WHERE id=$1",[id]);
  return updated[0] as PixInvoice;
}
