import { customerPhone, parseMoney } from "./cashback";

/** O que deu para entender de uma mensagem de pedido colada do WhatsApp. */
export type ParsedOrder = {
  name: string | null;
  phone: string | null;
  destination: string | null;
  total: number | null;
  notes: string | null;
  items: string[];
  /** Forma de pagamento, quando a mensagem diz (pix, dinheiro, cartão ou já pago). */
  paymentMethod: "pix" | "dinheiro" | "cartao" | "pago" | null;
  changeFor: number | null;
  deliveryFee: number | null;
};

// Cabeçalhos que o WhatsApp coloca ao copiar ou exportar mensagens:
//   "[21:30, 28/11/2026] João: oi"   (WhatsApp Web / Desktop)
//   "28/11/2026 21:30 - João: oi"    (conversa exportada no Android)
//   "[28/11/26 21:30:12] João: oi"   (conversa exportada no iPhone)
const HEADER = [
  /^\[\s*\d{1,2}:\d{2}(?::\d{2})?\s*,\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*\]\s*([^:]{1,60}):\s?(.*)$/,
  /^\[\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*\]\s*([^:]{1,60}):\s?(.*)$/,
  /^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*-\s*([^:]{1,60}):\s?(.*)$/,
];

const LABELS: [keyof Omit<ParsedOrder, "items" | "total"> | "total" | "district" | "complement" | "payment", RegExp][] = [
  ["name", /^(?:nome(?: do cliente| completo)?|cliente|para|pra)$/],
  ["phone", /^(?:tel(?:efone)?|cel(?:ular)?|whats(?:app)?|zap|fone|contato|n[uú]mero)$/],
  ["destination", /^(?:endere[cç]o(?: de entrega| para entrega)?|end|entrega|entregar em|local(?: de entrega)?|rua)$/],
  ["district", /^(?:bairro)$/],
  ["complement", /^(?:complemento|compl|apto|apartamento|bloco|casa|ponto de refer[eê]ncia|refer[eê]ncia|ref)$/],
  ["total", /^(?:total(?: do pedido| a pagar| geral)?|valor(?: total| do pedido)?|subtotal com entrega)$/],
  ["payment", /^(?:pagamento|forma de pagamento|pagar com|pagto|troco(?: para| pra)?)$/],
  ["notes", /^(?:obs|observa[cç](?:[aã]o|[oõ]es)|nota|detalhes)$/],
];

const STREET = /\b(?:rua|r\.|av\.?|avenida|travessa|tv\.|alameda|al\.|rodovia|rod\.|estrada|pra[cç]a|p[cç]a\.?|largo|servid[aã]o|quadra|qd\.?|conjunto|condom[ií]nio|residencial|ch[aá]cara|s[ií]tio)\s/i;
const ITEM = /^\s*(?:\d{1,3}\s*(?:x|un\.?|und\.?|unidades?)\s+|[-•*]\s*\d{0,3}\s*x?\s*)\S/i;
const MONEY = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d+(?:,\d{1,2})?)\s*(?:reais|conto)\b/gi;
const PHONE = /(?:\+?55[\s.-]?)?\(?\b[1-9]\d\)?[\s.-]?9?\s?\d{4}[\s.-]?\d{4}\b/g;
const GREETING = /^(?:ol[aá]|oi+|opa|boa (?:noite|tarde|dia)|bom dia|e a[ií])\b[^\n]*?(?:quero|gostaria|queria)?[^\n]*$/i;

function clean(s: string) { return s.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim(); }
function money(s: string): number | null {
  const m = new RegExp(MONEY.source, "i").exec(s);
  if (m) return parseMoney(m[1] || m[2]);
  const plain = s.match(/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/);
  return plain ? parseMoney(plain[1]) : null;
}
function allMoney(s: string): number[] {
  const out: number[] = [];
  for (const m of s.matchAll(new RegExp(MONEY.source, "gi"))) { const v = parseMoney(m[1] || m[2]); if (v != null) out.push(v); }
  return out;
}
function findPhone(s: string): string | null {
  for (const m of s.matchAll(new RegExp(PHONE.source, "g"))) { const p = customerPhone(m[0].trim()); if (p) return p; }
  return null;
}
function titleName(s: string) {
  const n = clean(s).replace(/[.,!?;:]+$/, "");
  if (n.length < 2 || n.length > 90 || /\d{3}/.test(n)) return null;
  return n;
}

/**
 * Lê uma mensagem de pedido (colada do WhatsApp, do cardápio digital ou digitada pelo cliente)
 * e tenta tirar nome, telefone, endereço, valor e observações. Tudo é sugestão: o painel mostra
 * os campos preenchidos para a pessoa conferir antes de criar o pedido.
 */
export function parseOrderText(input: string, options: { ownNames?: string[] } = {}): ParsedOrder {
  const own = (options.ownNames || []).map(n => clean(n).toLowerCase()).filter(Boolean);
  const out: ParsedOrder = { name: null, phone: null, destination: null, total: null, notes: null, items: [], paymentMethod: null, changeFor: null, deliveryFee: null };
  const kept: string[] = [];
  let subtotal: number | null = null;
  const notes: string[] = [];
  let district: string | null = null;
  const complement: string[] = [];
  const free: string[] = [];
  let senderName: string | null = null;

  const lines = String(input || "").replace(/\r/g, "").replace(/‎|‏|‪|‬/g, "").split("\n");
  for (const raw of lines) {
    let line = raw;
    for (const h of HEADER) {
      const m = line.match(h);
      if (!m) continue;
      const sender = clean(m[1]);
      line = m[2];
      if (own.includes(sender.toLowerCase())) { line = ""; break; } // mensagem do próprio estabelecimento
      const senderPhone = customerPhone(sender);
      if (senderPhone) out.phone ??= senderPhone;
      else if (!senderName && !/^(?:voc[eê]|you)$/i.test(sender)) senderName = titleName(sender);
      break;
    }
    line = clean(line);
    if (!line || /^<?(?:m[ií]dia oculta|media omitted|imagem ocultada|mensagem apagada)>?$/i.test(line)) continue;
    kept.push(line);
    // Taxa de entrega e subtotal vêm antes dos rótulos: "Taxa de entrega: R$ 5,00", "Subtotal: R$ 40,00".
    if (/\b(?:taxa(?: de entrega)?|frete)\b/i.test(line) && !/\btotal\b/i.test(line) && /\d/.test(line)) { out.deliveryFee = money(line.replace(/^.*?\b(?:taxa(?: de entrega)?|frete)\b/i, "")); continue; }
    if (/^subtotal\b/i.test(line)) { subtotal = money(line.replace(/^subtotal\b/i, "")); continue; }

    const labeled = line.match(/^([\p{L} .]{2,30}?)\s*[:=\-–]\s*(.+)$/u);
    if (labeled) {
      const key = labeled[1].toLowerCase().replace(/\./g, "").trim();
      const value = labeled[2].trim();
      const hit = LABELS.find(([, re]) => re.test(key));
      if (hit) {
        const [field] = hit;
        if (field === "name") out.name ??= titleName(value);
        else if (field === "phone") out.phone = findPhone(value) || customerPhone(value) || out.phone;
        else if (field === "destination") out.destination = value;
        else if (field === "district") district = value;
        else if (field === "complement") complement.push(value);
        else if (field === "total") out.total = money(value) ?? out.total;
        else if (field === "payment") notes.push(/troco/i.test(key) ? "Troco para " + value : "Pagamento: " + value);
        else notes.push(value);
        continue;
      }
    }
    if (ITEM.test(line)) { out.items.push(line.replace(/^[-•*]\s*/, "")); continue; }
    free.push(line);
  }

  // Frases soltas: "meu nome é Ana", "entregar na Rua X, 123", "troco pra 100", "total 45,90".
  for (const line of free) {
    const nameMatch = line.match(/\b(?:meu nome [eé]|me chamo|aqui [eé] (?:o |a )?|sou (?:o |a ))\s*([\p{L}' ]{2,60})/iu);
    if (nameMatch && !out.name) { out.name = titleName(nameMatch[1].split(/\s+(?:e|,|quero|gostaria|queria|do|da)\s+/i)[0]); continue; }
    if (!out.destination && STREET.test(line + " ") && /\d/.test(line)) {
      out.destination = line.replace(/^.*?\b(?:entregar|entrega|mora|moro|endere[cç]o [eé]|fica)\s+(?:n[ao]s?|em|:)?\s*/i, "").replace(/^(?:n[ao]|em)\s+/i, "");
      continue;
    }
    if (/^(?:bairro|jd\.?|jardim|vila|parque|centro)\b/i.test(line) && !district) { district = line.replace(/^bairro\s*/i, ""); continue; }
    if (/\btotal\b/i.test(line) && out.total == null) {
      out.total = money(line.replace(/^.*?\btotal\b/i, "").replace(/\btroco\b.*$/i, ""));
      const rest = line.match(/\b(?:troco|pix|cart[aã]o|dinheiro|d[eé]bito|cr[eé]dito)\b.*$/i);
      if (rest) notes.push(rest[0]);
      continue;
    }
    if (/\btroco\b/i.test(line)) { notes.push(line); continue; }
    if (/\b(?:pix|cart[aã]o|dinheiro|d[eé]bito|cr[eé]dito)\b/i.test(line) && line.length < 60) { notes.push(line); continue; }
    const wants = line.match(/\b(?:quero|queria|gostaria de|vou querer|me v[eê]|manda|pedir)\s+(.{3,160})$/i);
    if (wants && /\d|\b(?:um|uma|dois|duas|tr[eê]s)\b/i.test(wants[1])) { out.items.push(clean(wants[1]).replace(/[.!]+$/, "")); continue; }
    if (/\b(?:sem|com pouco|bem passad|ponto de refer|perto d|ao lado d|interfone|port[aã]o|apto|apartamento|bloco)\b/i.test(line) && !GREETING.test(line)) notes.push(line);
  }

  if (out.destination) {
    const parts = [out.destination.replace(/[.;]+$/, "")];
    if (district && !out.destination.toLowerCase().includes(district.toLowerCase())) parts.push(district);
    out.destination = parts.join(" - ").slice(0, 240);
  } else if (district) out.destination = district.slice(0, 240);
  if (complement.length) notes.unshift(complement.join(", "));

  if (out.total == null) {
    // Sem "Total:", usa o único valor em reais da mensagem, ou a soma dos itens com preço.
    const values = free.flatMap(allMoney);
    const itemValues = out.items.flatMap(allMoney);
    if (values.length === 1) out.total = values[0];
    else if (!values.length && itemValues.length) out.total = Math.round(itemValues.reduce((a, b) => a + b, 0) * 100) / 100;
  }
  // Pagamento: "troco pra 100", "vou pagar no pix", "Pagamento: Cartão na entrega", "já está pago".
  const all = kept.join("\n");
  const troco = all.match(/troco\s*(?:p\/|para|pra|de)?\s*(?:R\$\s*)?(\d+(?:[.,]\d{1,2})?)/i);
  if (troco) { out.changeFor = parseMoney(troco[1].replace(".", ",")); out.paymentMethod = "dinheiro"; }
  else if (/\bpix\b/i.test(all)) out.paymentMethod = "pix";
  else if (/\b(?:cart[aã]o|cr[eé]dito|d[eé]bito|maquininha)\b/i.test(all)) out.paymentMethod = "cartao";
  else if (/\bdinheiro\b/i.test(all)) out.paymentMethod = "dinheiro";
  else if (/\bj[aá] (?:est[aá] )?pago\b/i.test(all)) out.paymentMethod = "pago";
  // No Pitou o valor do pedido é só dos produtos: o "Total" costuma já incluir a taxa.
  if (subtotal != null) out.total = subtotal;
  else if (out.total != null && out.deliveryFee && out.total > out.deliveryFee) out.total = Math.round((out.total - out.deliveryFee) * 100) / 100;
  out.name ??= senderName;
  if (!out.phone) out.phone = findPhone(lines.join("\n").replace(/R\$\s*[\d.,]+/g, ""));

  const noteText = [out.items.length ? out.items.join("; ") : "", ...notes].filter(Boolean).join(" · ");
  out.notes = noteText ? noteText.slice(0, 300) : null;
  return out;
}

/** Quantos campos úteis saíram da mensagem: usado para decidir se o texto colado parece um pedido. */
export function parsedFieldCount(p: ParsedOrder) {
  return [p.name, p.phone, p.destination, p.total].filter(v => v != null && v !== "").length;
}
