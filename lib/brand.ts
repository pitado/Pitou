// Marca do estabelecimento: transforma as escolhas da aba "Sua marca" (cor, fundo, estampa, fonte, cantos)
// nas variáveis de cor e estilo do Pitou. Sem escolhas, nada muda e fica o visual padrão do Pitou.
// Usado no servidor (cardápio, validação) e no navegador (painel, acompanhamento, entregador, prévia).

export const PITOU_LIME = "#C3EA5C";
export const PITOU_BG = "#080A10";
const DARK_INK = "#0B1208";

type RGB = [number, number, number];

export function parseHex(hex: string | null | undefined): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const toHex = (c: RGB) => "#" + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];

export function luminance(c: RGB) {
  const [r, g, b] = c.map(v => { const s = v / 255; return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b;
}
export function contrast(a: RGB, b: RGB) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + .05) / (y + .05);
}

/** Texto escuro sobre cores claras, branco sobre as escuras. */
export function inkFor(hex: string | null | undefined) {
  const c = parseHex(hex);
  return c && luminance(c) > .36 ? DARK_INK : "#fff";
}

// ---------- Opções da aba "Sua marca" ----------

export const deliveryPatterns = {
  food: "Comidas",
  snacks: "Lanches",
  courier: "Motoboy",
  map: "Mapa",
  packaging: "Embalagens",
} as const;

export const patterns = {
  none: "Liso",
  ...deliveryPatterns,
  // Compatibilidade com os temas clássicos que já foram salvos.

  dots: "Bolinhas",
  grid: "Quadriculado",
  stripes: "Listras",
  checker: "Xadrez",
  waves: "Ondas",
} as const;
export type Pattern = keyof typeof patterns;

/** Fontes dos títulos (e do texto, quando indicado). Carregadas do Google Fonts só quando escolhidas. */
export const fonts = {
  pitou: { label: "Pitou", display: "", body: "", google: "" },
  classica: { label: "Clássica", display: '"Playfair Display", Georgia, serif', body: "", google: "Playfair+Display:wght@600;700" },
  arredondada: { label: "Arredondada", display: '"Nunito", system-ui, sans-serif', body: '"Nunito", system-ui, sans-serif', google: "Nunito:wght@400;600;700;800" },
  moderna: { label: "Moderna", display: '"Space Grotesk", system-ui, sans-serif', body: "", google: "Space+Grotesk:wght@500;600;700" },
  divertida: { label: "Divertida", display: '"Baloo 2", system-ui, sans-serif', body: "", google: "Baloo+2:wght@600;700;800" },
  manuscrita: { label: "Manuscrita", display: '"Pacifico", cursive', body: "", google: "Pacifico" },
  impacto: { label: "Impacto", display: '"Bebas Neue", Impact, sans-serif', body: "", google: "Bebas+Neue" },
} as const;
export type FontKey = keyof typeof fonts;

export const cornerStyles = { round: "Redondo", soft: "Suave", square: "Reto" } as const;
export type Corners = keyof typeof cornerStyles;

export type Theme = { bg?: string | null; pattern?: Pattern; font?: FontKey; corners?: Corners; bg_image?: string | null };

/** Cores sugeridas no painel. */
export const brandPresets = ["#C3EA5C", "#FF5A3C", "#FFB020", "#F43F5E", "#EC4899", "#A855F7", "#3B82F6", "#06B6D4", "#10B981", "#F97316"];
export const bgPresets = ["#080A10", "#111827", "#1E1B4B", "#3B0764", "#052E2B", "#3F1D0B", "#FFFFFF", "#FFF7ED", "#FDF2F8", "#ECFEFF", "#F0FDF4", "#FEF9C3"];

/** Aceita só valores conhecidos (o que vem do banco ou do formulário pode ter qualquer coisa). */
export function cleanTheme(raw: unknown): Theme {
  const t = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const out: Theme = {};
  if (typeof t.bg === "string" && parseHex(t.bg)) out.bg = t.bg.toUpperCase();
  if (typeof t.pattern === "string" && Object.prototype.hasOwnProperty.call(patterns, t.pattern) && t.pattern !== "none") out.pattern = t.pattern as Pattern;
  if (typeof t.font === "string" && t.font in fonts && t.font !== "pitou") out.font = t.font as FontKey;
  if (typeof t.corners === "string" && t.corners in cornerStyles && t.corners !== "round") out.corners = t.corners as Corners;
  if (typeof t.bg_image === "string" && /^\/api\/marca\/[0-9a-f-]{36}\/fundo\?v=[a-z0-9]+$/.test(t.bg_image)) out.bg_image = t.bg_image;
  return out;
}

export const fontHref = (theme: Theme | null | undefined) => {
  const f = theme?.font ? fonts[theme.font] : null;
  return f?.google ? `https://fonts.googleapis.com/css2?family=${f.google}&display=swap` : null;
};

/** A cor de destaque precisa aparecer bem sobre o fundo: clareia (fundo escuro) ou escurece (fundo claro) mantendo o tom. */
function accentOn(color: RGB, bg: RGB) {
  const toward = luminance(bg) > .4 ? BLACK : WHITE;
  let out = color;
  for (let t = 0; t <= 1 && contrast(out, bg) < 3; t += .04) out = mix(color, toward, t);
  return out;
}

// Estampas vetoriais originais, sem imagens externas e sem depender de fontes.
// Todos os desenhos usam a mesma linguagem de ícones lineares do painel.
type DeliveryPattern = keyof typeof deliveryPatterns;
const motifs: Record<DeliveryPattern, [string, string]> = {
  food: [
    '<path d="M4 19 12 3l8 16c-5 3-11 3-16 0Z"/><path d="M5.5 16.5c4.5 2.3 8.5 2.3 13 0"/><circle cx="12" cy="10" r="1.2"/><circle cx="9.5" cy="14" r=".9"/><circle cx="15" cy="14" r=".9"/>',
    '<path d="M3 17h18M5 15a7 7 0 0 1 14 0M12 6V4M2 20h20"/><path d="M11 4h2"/>',
  ],
  snacks: [
    '<path d="M3 11h18a9 9 0 0 0-18 0ZM3 14h18M4 17h16a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM9 7h.01M15 7h.01"/>',
    '<path d="M6 8h12l-1.5 13h-9L6 8ZM5 8h14M13 8l2-5 4-1M8 12h8"/>',
  ],
  courier: [
    '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M6 18h5l3-5 4 5M14 13l-2-5h4M3 12h6l3 3M2 8h6v4H2z"/><path d="M0 15h2"/>',
    '<path d="M3 6h8M1 10h7M4 14h5M11 17h8l3-5M12 7l4 3 4-3"/><circle cx="15" cy="4" r="2"/><circle cx="12" cy="20" r="2"/><circle cx="20" cy="20" r="2"/>',
  ],
  map: [
    '<path d="M12 21s-7-6-7-12a7 7 0 1 1 14 0c0 6-7 12-7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
    '<circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/><path stroke-dasharray="3 3" d="M6 19h3a4 4 0 0 0 0-8H8a3 3 0 0 1 0-6h10"/>',
  ],
  packaging: [
    '<path d="M5 8h14l2 13H3L5 8Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4M10 15h4M12 13v4"/>',
    '<path d="m3 10 9-5 9 5-9 5-9-5ZM3 10v8l9 4 9-4v-8M12 15v7M7 7.5l10 5.5"/>',
  ],
};

export function isDeliveryPattern(p: Pattern): p is DeliveryPattern {
  return Object.prototype.hasOwnProperty.call(deliveryPatterns, p);
}

function vectorPattern(p: DeliveryPattern, ink: string, preview = false) {
  const [first, second] = motifs[p];
  const content = preview
    ? '<g transform="translate(4 4)">' + first + '</g>'
    : '<g transform="translate(12 12) rotate(-12 12 12)">' + first + '</g><g transform="translate(60 58) rotate(12 12 12)">' + second + '</g>';
  const side = preview ? 32 : 96;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + side + ' ' + side + '" width="' + side + '" height="' + side + '" fill="none" stroke="' + ink + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity="' + (preview ? '.8' : '.18') + '">' + content + '</svg>';
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}

/** Amostra ampliada apenas no seletor; a estampa da página continua discreta. */
export function deliveryPatternPreview(p: Pattern, bg?: string | null): Record<string, string> {
  if (!isDeliveryPattern(p)) return {};
  const light = luminance(parseHex(bg) || parseHex(PITOU_BG)!) > .4;
  return { backgroundImage: vectorPattern(p, light ? "#0A0E19" : "#FFFFFF", true), backgroundPosition: "center", backgroundRepeat: "no-repeat" };
}

function patternLayer(p: Pattern, ink: string): { image: string; size: string } {
  if (isDeliveryPattern(p)) return { image: vectorPattern(p, ink), size: "96px 96px" };
  const c = `color-mix(in srgb, ${ink} 14%, transparent)`;
  switch (p) {
    case "dots": return { image: `radial-gradient(${c} 2.2px, transparent 2.6px)`, size: "22px 22px" };
    case "grid": return { image: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, size: "28px 28px, 28px 28px" };
    case "stripes": return { image: `repeating-linear-gradient(135deg, ${c} 0 10px, transparent 10px 26px)`, size: "auto" };
    case "checker": return { image: `conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0)`, size: "44px 44px" };
    case "waves": return { image: `radial-gradient(circle at 50% 0, transparent 14px, ${c} 15px 17px, transparent 18px)`, size: "36px 18px" };
    default: return { image: "", size: "" };
  }
}

/**
 * Estilo para o elemento .pt (ou para a prévia): variáveis de cor, fundo, fonte e cantos.
 * Vazio quando o estabelecimento usa o visual padrão do Pitou.
 */
export function brandStyle(color: string | null | undefined, rawTheme?: Theme | null): Record<string, string> {
  const theme = cleanTheme(rawTheme);
  const style: Record<string, string> = {};
  const bg = parseHex(theme.bg) || parseHex(PITOU_BG)!;
  const light = luminance(bg) > .4;

  if (theme.bg) {
    const surface = light ? mix(bg, WHITE, .75) : mix(bg, WHITE, .06);
    const surface2 = light ? mix(bg, BLACK, .04) : mix(bg, WHITE, .1);
    Object.assign(style, {
      "--p-bg": toHex(bg), "--bg": toHex(bg),
      "--p-surface": toHex(surface), "--card": toHex(surface),
      "--p-surface-2": toHex(surface2), "--surface-2": toHex(surface2),
      "--p-glass": `color-mix(in srgb, ${toHex(light ? mix(bg, WHITE, .6) : mix(bg, WHITE, .04))} 82%, transparent)`,
    });
    if (light) Object.assign(style, {
      "--p-text": "#12151F", "--ink": "#12151F",
      "--p-text-2": "#3D4455", "--subtle": "#3D4455",
      "--p-text-3": "#646B7D", "--faint": "#646B7D",
      "--p-line": "rgba(10, 14, 25, .1)", "--line": "rgba(10, 14, 25, .1)",
      "--p-line-strong": "rgba(10, 14, 25, .2)", "--line-strong": "rgba(10, 14, 25, .2)",
      "--pt-overlay": "rgba(10, 14, 25, .05)", "--pt-overlay-2": "rgba(10, 14, 25, .09)",
      colorScheme: "light",
    });
  }

  const chosen = parseHex(color);
  if (chosen || theme.bg) {
    const accent = accentOn(chosen || parseHex(PITOU_LIME)!, bg);
    const hex = toHex(accent);
    const ink = inkFor(hex);
    const darkInk = ink !== "#fff";
    const soft = toHex(darkInk ? mix(accent, WHITE, .8) : mix(accent, BLACK, .45));
    // As variáveis curtas (--lime…) também, para funcionar em qualquer elemento, não só no .pt.
    Object.assign(style, {
      "--p-lime": hex, "--lime": hex,
      "--p-lime-ink": ink, "--lime-ink": ink,
      "--p-lime-soft": soft, "--lime-soft": soft,
      "--lime-hover": toHex(mix(accent, darkInk ? WHITE : BLACK, .18)),
      "--lime-soft-hover": toHex(mix(parseHex(soft)!, darkInk ? WHITE : BLACK, .4)),
    });
  }

  if (theme.font) {
    const f = fonts[theme.font];
    if (f.display) style["--p-display"] = f.display;
    if (f.body) style["--p-body"] = f.body;
    if (theme.font === "manuscrita" || theme.font === "classica") style["--pt-track"] = "0";
    if (theme.font === "impacto") style["--pt-track"] = ".02em";
  }
  if (theme.corners) {
    style["--radius"] = theme.corners === "soft" ? "16px" : "4px";
    style["--pt-pill"] = theme.corners === "soft" ? "14px" : "4px";
  }

  const layers: string[] = [], sizes: string[] = [];
  if (theme.pattern) {
    const p = patternLayer(theme.pattern, light ? "#0A0E19" : "#FFFFFF");
    layers.push(p.image); sizes.push(p.size);
  }
  if (theme.bg_image) {
    // Véu da cor de fundo por cima da foto, para o texto continuar legível.
    const veil = `color-mix(in srgb, ${toHex(bg)} ${light ? 62 : 58}%, transparent)`;
    layers.push(`linear-gradient(${veil}, ${veil})`, `url("${theme.bg_image}")`);
    sizes.push("auto", "cover");
  }
  if (layers.length) {
    style.backgroundImage = layers.join(", ");
    style.backgroundSize = sizes.join(", ");
    style.backgroundPosition = "center";
    style.backgroundAttachment = "fixed";
  }
  return style;
}
