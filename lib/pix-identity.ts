import type { PixInvoice, PixPayment } from "./pix";

export function matchesPix(i: PixInvoice, p: PixPayment) {
  return p.external_reference==="pitou_pix:"+i.id && /^\d+$/.test(String(p.id)) &&
    (!i.provider_id || i.provider_id===String(p.id)) && p.payment_method_id==="pix" && p.currency_id==="BRL" &&
    Math.round(Number(p.transaction_amount)*100)===Math.round(Number(i.amount)*100);
}
