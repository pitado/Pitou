// Lê uma mensagem de pedido colada do WhatsApp e tenta preencher o formulário.
// É só um atalho: o atendente confere tudo antes de criar o pedido.

export type ParsedOrder = {
  customer_name?: string; customer_phone?: string; destination?: string; notes?: string;
  total_amount?: string; delivery_fee?: string; payment_method?: "pix" | "dinheiro" | "cartao" | "pago"; change_for?: string;
};

const MONEY = String.raw`R?\$?\s*(\d{1,5}(?:[.,]\d{3})*(?:[.,]\d{1,2})?)`;
const money = (v: string) => {
  let s = v.trim();
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n.toFixed(2).replace(".", ",") : undefined;
};
const after = (line: string) => line.replace(/^[^:]*:\s*/, "").trim();
const clean = (line: string) => line.replace(/[*_~`]/g, "").replace(/^[\s\-•·>]+/, "").trim();

export function parseOrderMessage(raw: string): ParsedOrder {
  const out: ParsedOrder = {};
  const lines = raw.split(/\r?\n/).map(clean).filter(Boolean)
    // Cabeçalho do WhatsApp copiado ("[20:15, 28/11/2026] Ana: ...").
    .map(l => l.replace(/^\[\d{1,2}:\d{2}(?:,[^\]]*)?\]\s*[^:]{1,40}:\s*/, ""));
  const text = lines.join("\n");
  const rest: string[] = [];
  const notes: string[] = [];
  let subtotal: string | undefined, grand: string | undefined;

  const phone = text.match(/(?:\+?55\s?)?\(?\b(\d{2})\)?\s?(9?\s?\d{4})[\s.-]?(\d{4})\b/);
  if (phone) out.customer_phone = (phone[1] + phone[2] + phone[3]).replace(/\D/g, "");

  for (const line of lines) {
    const low = line.toLowerCase();
    if (/^(nome|cliente)\b\s*:/.test(low)) { out.customer_name = after(line); continue; }
    if (/^(endere[cç]o|end\.?|entrega em|local)\b\s*:/.test(low)) { out.destination = after(line); continue; }
    if (/^(bairro|complemento|compl\.?|refer[eê]ncia|ponto de refer[eê]ncia|cidade|cep)\b\s*:/.test(low)) {
      const v = after(line);
      if (/^(refer|ponto)/.test(low)) notes.push("Ref.: " + v);
      else out.destination = out.destination ? `${out.destination}, ${v}` : v;
      continue;
    }
    if (/^(tel|telefone|fone|whats|whatsapp|celular)\b\s*:/.test(low)) continue;
    if (/^(obs|observa[cç][aã]o|observa[cç][oõ]es)\b\s*:?/.test(low)) { const v = after(line); if (v) notes.push(v); continue; }
    const troco = line.match(new RegExp(String.raw`troco\s*(?:p\/|para|pra|de)?\s*` + MONEY, "i"));
    if (troco) { out.change_for = money(troco[1]); out.payment_method ??= "dinheiro"; continue; }
    const fee = line.match(new RegExp(String.raw`(?:taxa(?:\s+de)?(?:\s+entrega)?|frete|entrega)\s*:?\s*` + MONEY, "i"));
    if (fee && /taxa|frete|entrega/i.test(line) && !/total/i.test(line)) { out.delivery_fee = money(fee[1]); continue; }
    const total = line.match(new RegExp(String.raw`(?:total|valor|subtotal)\b[^\d]{0,12}` + MONEY, "i"));
    if (total) { if (/subtotal/i.test(line)) subtotal = money(total[1]); else grand = money(total[1]); continue; }
    if (/\bpix\b/i.test(line)) { out.payment_method = "pix"; if (/pagamento|pagar|forma/i.test(line)) continue; }
    else if (/\b(cart[aã]o|cr[eé]dito|d[eé]bito|maquininha)\b/i.test(line)) { out.payment_method = "cartao"; if (/pagamento|pagar|forma/i.test(line)) continue; }
    else if (/\bdinheiro\b/i.test(line)) { out.payment_method = "dinheiro"; if (/pagamento|pagar|forma/i.test(line)) continue; }
    else if (/\bj[aá] pago\b|\bpago\b/i.test(line) && line.length < 30) { out.payment_method = "pago"; continue; }
    if (!out.destination && /^(rua|r\.|av\.?|avenida|travessa|tv\.?|alameda|al\.|rodovia|rod\.|estrada|pra[cç]a|largo)\s/i.test(line)) { out.destination = line; continue; }
    rest.push(line);
  }
  // "Total" costuma já incluir a taxa; no Pitou o valor do pedido é só dos produtos.
  const num = (v?: string) => v ? Number(v.replace(",", ".")) : 0;
  if (subtotal) out.total_amount = subtotal;
  else if (grand) out.total_amount = out.delivery_fee && num(grand) > num(out.delivery_fee) ? (num(grand) - num(out.delivery_fee)).toFixed(2).replace(".", ",") : grand;
  // Itens do pedido ("2x X-Burger", "1 Coca 2L") vão para as observações.
  const items = rest.filter(l => /^\d+\s*(x|un\.?|\b)/i.test(l) && !(phone && l.includes(phone[0])));
  if (items.length) notes.unshift(items.join(", "));
  if (!out.customer_name) {
    const candidate = rest.find(l => !items.includes(l) && /^[A-Za-zÀ-ÿ' ]{3,40}$/.test(l) && !/pedido|ol[aá]|boa (noite|tarde)|bom dia|oi\b|card[aá]pio|obrigad/i.test(l));
    if (candidate) out.customer_name = candidate;
  }
  if (notes.length) out.notes = notes.join(" · ").slice(0, 300);
  if (out.destination) out.destination = out.destination.slice(0, 240);
  if (out.customer_name) out.customer_name = out.customer_name.slice(0, 90);
  return out;
}
