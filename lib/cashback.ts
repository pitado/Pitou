/** Telefones brasileiros: uma carteira por DDD e número, com ou sem +55. */
export function customerPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!/^[+\d\s().-]+$/.test(value)) return null;
  let n = value.replace(/\D/g, "");
  if ((n.length === 12 || n.length === 13) && n.startsWith("55")) n = n.slice(2);
  return /^[1-9]\d{9,10}$/.test(n) ? n : null;
}

/** Valores em reais: aceita decimal com vírgula ou ponto e milhares no padrão brasileiro. */
export function parseMoney(value: unknown): number | null {
  let n: number;
  if (typeof value === "number") n = value;
  else if (typeof value === "string") {
    const s = value.trim();
    if (/^\d+(?:,\d{1,2})?$/.test(s)) n = Number(s.replace(",", "."));
    else if (/^\d+\.\d{1,2}$/.test(s)) n = Number(s);
    else if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
    else return null;
  } else return null;
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? Math.round(n * 100) / 100 : null;
}
