// Forma de pagamento e valor a cobrar na entrega. Sem dependências: usado no painel, no entregador e nas rotas.
const brlFormat = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = (v: number) => brlFormat.format(v);

export const paymentLabel: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão na entrega", pago: "Já pago" };
/** Quanto cobrar do cliente na porta: produtos − cashback + taxa de entrega. "Já pago" não cobra nada. */
export function amountToCharge(o: { total_amount: number | null; cashback_used?: number | null; delivery_fee?: number | null; payment_method?: string | null }) {
  if (o.payment_method === "pago") return 0;
  if (o.total_amount == null && o.delivery_fee == null) return null;
  const value = Math.max(0, (o.total_amount || 0) - (o.cashback_used || 0)) + (o.delivery_fee || 0);
  return Math.round(value * 100) / 100;
}
/** Texto curto do pagamento: "Dinheiro · troco p/ R$ 50,00". */
export function paymentText(o: { payment_method?: string | null; change_for?: number | null; total_amount: number | null; cashback_used?: number | null; delivery_fee?: number | null }) {
  if (!o.payment_method) return "";
  let s = paymentLabel[o.payment_method] || o.payment_method;
  if (o.payment_method === "dinheiro" && o.change_for) {
    const due = amountToCharge(o) || 0;
    s += ` · troco p/ ${brl(o.change_for)}` + (o.change_for > due ? ` (levar ${brl(o.change_for - due)})` : "");
  }
  return s;
}
