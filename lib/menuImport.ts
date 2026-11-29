// Importação de cardápio: tipos e leitura sem IA (planilha CSV ou texto colado).
// Roda no servidor e no navegador, sem dependências.


export type ImportItem = { name: string; description: string; category: string; price: number | null; photo_url: string };

export const MAX_IMPORT_ITEMS = 300;

const clean = (v: unknown, max: number) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Mesmas regras de lib/cashback.ts parseMoney (copiado para este arquivo não ter dependências). */
function parseMoney(value: unknown): number | null {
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

/** Preço em texto livre ("R$ 1.234,50", "12.9", "25") ou número. */
export function priceFrom(v: unknown): number | null {
  if (typeof v === "number") return parseMoney(v);
  if (typeof v !== "string") return null;
  const s = v.replace(/r\$|\s/gi, "");
  if (!s) return null;
  const direct = parseMoney(s);
  if (direct !== null) return direct;
  // "12.9" ou "1234.5": ponto decimal com uma casa.
  if (/^\d+\.\d$/.test(s)) return parseMoney(Number(s));
  return null;
}

/** "LANCHES" vira "Lanches"; nomes já escritos normalmente ficam como estão. */
function titleIfShouting(s: string) {
  const letters = s.replace(/[^a-zà-ú]/gi, "");
  if (letters.length < 3 || letters !== letters.toUpperCase()) return s;
  return s.toLocaleLowerCase("pt-BR").replace(/(^|\s)(\p{L})/gu, (_, sp, ch) => sp + ch.toLocaleUpperCase("pt-BR"));
}

/** Deixa um item no formato que o painel aceita, ou null se não tem nome. */
export function normalizeItem(raw: Record<string, unknown>): ImportItem | null {
  const name = clean(raw.name, 90);
  if (name.length < 2) return null;
  const photo = clean(raw.photo_url, 600);
  return {
    name,
    description: clean(raw.description, 400),
    category: titleIfShouting(clean(raw.category, 60)),
    price: priceFrom(raw.price),
    photo_url: /^https:\/\//i.test(photo) ? photo : "",
  };
}

export function normalizeItems(list: unknown): ImportItem[] {
  if (!Array.isArray(list)) return [];
  const out: ImportItem[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const item = normalizeItem(raw as Record<string, unknown>);
    if (item) out.push(item);
    if (out.length >= MAX_IMPORT_ITEMS) break;
  }
  return out;
}

// ---------- Planilha (CSV / colado do Excel ou Google Planilhas) ----------

function splitRow(line: string, sep: string): string[] {
  const cells: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur.trim() === "") { quoted = true; cur = ""; }
    else if (ch === sep) { cells.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/** Junta linhas quebradas dentro de aspas (descrições com Enter). */
function csvLines(text: string): string[] {
  const lines: string[] = [];
  let buf = "";
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    buf = buf ? `${buf} ${line}` : line;
    if (((buf.match(/"/g) || []).length % 2) === 0) { lines.push(buf); buf = ""; }
  }
  if (buf) lines.push(buf);
  return lines.filter(l => l.trim() !== "");
}

const HEADERS: Record<keyof ImportItem, RegExp> = {
  name: /^(nome|produto|item|titulo|título|name|prato)/i,
  description: /^(descri|detalhe|ingredientes|description|obs)/i,
  category: /^(categoria|grupo|seção|secao|se[cç][aã]o|tipo|category)/i,
  price: /^(pre[cç]o|valor|price|r\$)/i,
  photo_url: /^(foto|imagem|image|photo|url)/i,
};

function detectSeparator(header: string): string | null {
  const counts = ["\t", ";", ","].map(sep => [sep, header.split(sep).length - 1] as const).sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : null;
}

/** Lê uma planilha com cabeçalho (nome, preço, categoria, descrição, foto). Retorna null se não parece planilha. */
export function parseSpreadsheet(text: string): ImportItem[] | null {
  const lines = csvLines(text.replace(/^﻿/, ""));
  if (lines.length < 2) return null;
  const sep = detectSeparator(lines[0]);
  if (!sep) return null;
  const header = splitRow(lines[0], sep);
  const col: Partial<Record<keyof ImportItem, number>> = {};
  header.forEach((h, i) => {
    for (const key of Object.keys(HEADERS) as (keyof ImportItem)[])
      if (col[key] === undefined && HEADERS[key].test(h.trim())) { col[key] = i; break; }
  });
  if (col.name === undefined || col.price === undefined) return null;
  const rows = lines.slice(1).map(line => splitRow(line, sep));
  return normalizeItems(rows.map(cells => {
    const get = (k: keyof ImportItem) => col[k] === undefined ? "" : cells[col[k]!] ?? "";
    return { name: get("name"), description: get("description"), category: get("category"), price: get("price"), photo_url: get("photo_url") };
  }));
}

// ---------- Texto livre (copiado de um site, PDF ou WhatsApp) ----------

const PRICE_RE = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+(?:[.,]\d{1,2})?)\s*$/i;
const PRICE_ONLY_RE = /^(?:a partir de\s*)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+(?:[.,]\d{1,2})?)$/i;

function stripLeaders(s: string) { return s.replace(/[\s.·•…_\-–—:|]+$/, "").replace(/^[\s•*\-–—·]+/, "").trim(); }

/** Linha curta sem vírgula nem ponto final, ou em caixa alta: parece título de categoria. */
function looksLikeHeading(line: string) {
  if (line.length > 40 || /[,;]|\.$/.test(line)) return false;
  const letters = line.replace(/[^a-zà-ú]/gi, "");
  if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
  return line.split(" ").length <= 3;
}

/**
 * Lê texto livre linha a linha. Entende "Nome ..... R$ 25,00", preço na linha de baixo,
 * descrição na linha seguinte e títulos de categoria. O resultado sempre passa pela revisão.
 */
export function parseFreeText(text: string): ImportItem[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map(l => l.replace(/\s+/g, " ").trim());
  const items: Record<string, unknown>[] = [];
  let category = "";
  let pending: string | null = null; // linha sem preço: nome, categoria ou descrição
  let last: Record<string, unknown> | null = null;

  const priceOf = (line: string) => {
    const only = line.match(PRICE_ONLY_RE);
    if (only) return { name: "", price: only[1] };
    if (!/r\$|\d,\d{2}\s*$|[.…·_]{2,}\s*\d/i.test(line)) return null; // número solto no fim não é preço ("Combo 2")
    const m = line.match(PRICE_RE);
    if (!m || m.index === undefined) return null;
    return { name: stripLeaders(line.slice(0, m.index)), price: m[1] };
  };
  // Decide o que era a linha pendente quando ela não virou nome de produto.
  const settle = () => {
    if (pending === null) return;
    if (last && !last.description && !looksLikeHeading(pending)) last.description = pending;
    else { category = clean(stripLeaders(pending), 60); last = null; }
    pending = null;
  };

  for (const line of lines) {
    if (!line) { settle(); last = null; continue; }
    const hit = priceOf(line);
    if (!hit) { settle(); pending = line; continue; }
    if (hit.name) {
      settle();
      last = { name: hit.name, price: hit.price, category, description: "" };
      items.push(last);
    } else if (pending !== null) {
      last = { name: stripLeaders(pending), price: hit.price, category, description: "" };
      items.push(last);
      pending = null;
    }
  }
  if (pending !== null && last && !last.description) last.description = pending;
  return normalizeItems(items);
}

/** Planilha se tiver cabeçalho reconhecível; senão, texto livre. */
export function parseMenuText(text: string): { items: ImportItem[]; source: "planilha" | "texto" } {
  const sheet = parseSpreadsheet(text);
  if (sheet && sheet.length) return { items: sheet, source: "planilha" };
  return { items: parseFreeText(text), source: "texto" };
}
