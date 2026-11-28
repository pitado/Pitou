"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ImageUp, Phone, RotateCcw, Trash2 } from "lucide-react";
import { api } from "../components/client";
import BrandLogo from "../components/BrandLogo";
import BrandFont from "../components/BrandFont";
import {
  bgPresets, brandPresets, brandStyle, cleanTheme, cornerStyles, deliveryPatterns, deliveryPatternPreview, isDeliveryPattern, fonts, parseHex, patterns, PITOU_BG, PITOU_LIME,
  type Corners, type FontKey, type Pattern, type Theme,
} from "../../lib/brand";
import type { Overview } from "./types";

type Kind = "logo" | "fundo";
const sizes: Record<Kind, { side: number; bytes: number }> = { logo: { side: 512, bytes: 290_000 }, fundo: { side: 1600, bytes: 680_000 } };

/** Reduz a imagem no navegador e converte para WebP/PNG/JPG. SVG também vira imagem comum. */
async function shrink(file: File, kind: Kind): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem (PNG, JPG, WebP ou SVG).");
  if (file.size > 15_000_000) throw new Error("A imagem passa de 15 MB. Escolha uma menor.");
  const { side, bytes } = sizes[kind];
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { throw new Error("Não foi possível abrir esta imagem. Tente PNG ou JPG."); }
    const w0 = img.naturalWidth || side, h0 = img.naturalHeight || side;
    const vector = file.type === "image/svg+xml";
    const scale = vector ? side / Math.max(w0, h0) : Math.min(1, side / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const size = (d: string) => Math.ceil((d.length - d.indexOf(",") - 1) * 3 / 4);
    const attempts = kind === "logo"
      ? [["image/webp", .92], ["image/png", 1], ["image/webp", .8], ["image/jpeg", .85]] as const
      : [["image/webp", .82], ["image/jpeg", .82], ["image/webp", .65], ["image/jpeg", .65]] as const;
    for (const [type, q] of attempts) {
      const data = canvas.toDataURL(type, q);
      if (data.startsWith("data:" + type) && size(data) <= bytes) return data;
    }
    throw new Error("A imagem ficou grande demais. Use uma mais simples.");
  } finally { URL.revokeObjectURL(url); }
}

function Swatches({ colors, value, fallback, onPick, label, defaultLabel }: {
  colors: string[]; value: string | null; fallback: string; onPick: (c: string | null) => void; label: string; defaultLabel: string;
}) {
  const [hex, setHex] = useState((value || fallback).toUpperCase());
  useEffect(() => { setHex((value || fallback).toUpperCase()); }, [value, fallback]);
  const current = (value || fallback).toUpperCase();
  return <div className="pt-swatches" role="group" aria-label={label}>
    {colors.map(c => <button key={c} type="button" className="pt-swatch" style={{ "--sw": c } as CSSProperties}
      aria-label={c === fallback ? defaultLabel : "Cor " + c} aria-pressed={current === c}
      onClick={() => onPick(c === fallback ? null : c)} />)}
    <label className="pt-swatch pt-swatch-custom" title="Escolher outra cor">
      <input type="color" aria-label={label + ": outra cor"} value={current.toLowerCase()} onChange={ev => onPick(ev.target.value.toUpperCase())} />
    </label>
    <input className="pt-input pt-hex" value={hex} maxLength={7} aria-label={label + ": código"} onChange={ev => {
      const v = (ev.target.value.startsWith("#") ? ev.target.value : "#" + ev.target.value).toUpperCase();
      setHex(v);
      if (v.length === 7 && parseHex(v)) onPick(v === fallback ? null : v);
    }} />
  </div>;
}

function Choice<T extends string>({ options, value, onPick, label, render }: {
  options: Record<T, string>; value: T; onPick: (v: T) => void; label: string; render?: (key: T, text: string) => ReactNode;
}) {
  return <div className="pt-choices" role="group" aria-label={label}>
    {(Object.entries(options) as [T, string][]).map(([key, text]) =>
      <button key={key} type="button" className="pt-choice" aria-pressed={value === key} onClick={() => onPick(key)}>{render ? render(key, text) : text}</button>)}
  </div>;
}

const fontOptions = Object.fromEntries(Object.entries(fonts).map(([k, f]) => [k, f.label])) as Record<FontKey, string>;
const sameTheme = (a: Theme, b: Theme) => JSON.stringify(cleanTheme(a)) === JSON.stringify(cleanTheme(b));

export default function BrandTab({ data, refresh, onLive }: {
  data: Overview; refresh: () => Promise<void>; onLive: (look: { color: string | null; theme: Theme } | null) => void;
}) {
  const e = data.establishment;
  const [color, setColor] = useState<string | null>(e.brand_color);
  const [theme, setTheme] = useState<Theme>(cleanTheme(e.theme));
  const [message, setMessage] = useState(e.customer_message || "");
  const [logo, setLogo] = useState<string | null>(e.logo_url);
  const [busy, setBusy] = useState<"" | Kind | "save">("");
  const [over, setOver] = useState<Kind | "">("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const files = { logo: useRef<HTMLInputElement>(null), fundo: useRef<HTMLInputElement>(null) };

  // O painel inteiro acompanha as escolhas enquanto esta aba está aberta.
  useEffect(() => { onLive({ color, theme }); }, [color, theme, onLive]);
  useEffect(() => () => onLive(null), [onLive]);

  const dirty = (color || null) !== (e.brand_color || null) || !sameTheme({ ...theme, bg_image: null }, { ...cleanTheme(e.theme), bg_image: null })
    || message.trim() !== (e.customer_message || "");
  const update = (patch: Partial<Theme>) => { setTheme(t => cleanTheme({ ...t, ...patch })); setSaved(""); };

  async function upload(kind: Kind, f: File | undefined) {
    if (!f) return;
    setBusy(kind); setError(""); setSaved("");
    try {
      const image = await shrink(f, kind);
      const res = await api<{ url: string }>("/api/painel/marca", { body: { kind, image } });
      if (kind === "logo") setLogo(res.url); else update({ bg_image: res.url });
      await refresh();
      setSaved(kind === "logo" ? "Logo atualizada. Ela já aparece no painel, para o cliente, no entregador e no cardápio." : "Imagem de fundo salva.");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(""); const input = files[kind].current; if (input) input.value = ""; }
  }
  async function remove(kind: Kind) {
    setBusy(kind); setError(""); setSaved("");
    try {
      await api(`/api/painel/marca?kind=${kind}`, { method: "DELETE" });
      if (kind === "logo") setLogo(null); else update({ bg_image: null });
      await refresh();
      setSaved(kind === "logo" ? "Logo removida. Voltou o símbolo do Pitou." : "Imagem de fundo removida.");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(""); }
  }
  async function save() {
    setBusy("save"); setError(""); setSaved("");
    try {
      await api("/api/painel/settings", { method: "PATCH", body: { brand_color: color || "", theme, customer_message: message } });
      await refresh();
      setSaved("Pronto! Sua marca foi salva e já aparece para os seus clientes.");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(""); }
  }
  function resetAll() {
    setColor(null);
    setTheme(t => cleanTheme({ bg_image: t.bg_image }));
    setSaved("");
  }

  const drop = (kind: Kind) => ({
    "data-over": over === kind ? "" : undefined,
    onDragOver: (ev: React.DragEvent) => { ev.preventDefault(); setOver(kind); },
    onDragLeave: () => setOver(""),
    onDrop: (ev: React.DragEvent) => { ev.preventDefault(); setOver(""); upload(kind, ev.dataTransfer.files?.[0]); },
  });
  const currentPattern = theme.pattern || "none";
  // Quem já usa uma estampa clássica pode mantê-la; os novos temas mostram os modelos de delivery.
  const backgroundPatterns = {
    none: patterns.none, ...deliveryPatterns,
    ...(!isDeliveryPattern(currentPattern) && currentPattern !== "none" ? { [currentPattern]: patterns[currentPattern] } : {}),
  } as Record<Pattern, string>;
  const custom = Boolean(color) || Object.keys(cleanTheme({ ...theme, bg_image: null })).length > 0;

  return <div className="pt-brand-grid">
    <div className="pt-stack">
      <div className="pt-card pt-stack">
        <div className="pt-between">
          <div>
            <h2>Sua marca</h2>
            <p className="pt-muted" style={{ marginTop: 4 }}>Deixe o Pitou com a cara do seu negócio, como um perfil: logo, cores, fundo e fonte. Vale para o painel, a tela em que o cliente acompanha o pedido, o app do entregador e o cardápio.</p>
          </div>
          {custom && <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={resetAll}><RotateCcw size={15} /> Voltar ao padrão Pitou</button>}
        </div>
      </div>

      <section className="pt-card pt-stack" aria-labelledby="marca-logo">
        <h3 id="marca-logo">1. Logo</h3>
        <div className="pt-logo-drop" {...drop("logo")}>
          <div className="pt-logo-box"><BrandLogo logo={logo} name={e.name} size={64} /></div>
          <div className="pt-stack pt-grow" style={{ gap: 8 }}>
            <p className="pt-small pt-muted">{logo ? "Sua logo aparece no lugar do símbolo do Pitou." : "Sem logo, aparece o símbolo do Pitou."} PNG, JPG, WebP ou SVG. Arraste aqui ou clique. Fundo transparente fica melhor.</p>
            <div className="pt-row">
              <button type="button" className="pt-btn pt-btn-sm" disabled={!!busy} onClick={() => files.logo.current?.click()}><ImageUp size={16} /> {busy === "logo" ? "Enviando…" : logo ? "Trocar logo" : "Enviar logo"}</button>
              {logo && <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={!!busy} onClick={() => remove("logo")}><Trash2 size={16} /> Remover</button>}
            </div>
          </div>
          <input ref={files.logo} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={ev => upload("logo", ev.target.files?.[0])} />
        </div>
      </section>

      <section className="pt-card pt-stack" aria-labelledby="marca-cor">
        <h3 id="marca-cor">2. Cor principal</h3>
        <p className="pt-small pt-muted">Botões, abas, destaques e o cartão do pedido.</p>
        <Swatches colors={brandPresets} value={color} fallback={PITOU_LIME} label="Cor principal" defaultLabel="Verde do Pitou (padrão)" onPick={c => { setColor(c); setSaved(""); }} />
        <p className="pt-small pt-muted">Se a cor ficar apagada no fundo escolhido, ela é ajustada um pouco para continuar legível.</p>
      </section>

      <section className="pt-card pt-stack" aria-labelledby="marca-fundo">
        <h3 id="marca-fundo">3. Fundo</h3>
        <div className="pt-field"><span>Cor do fundo (escuro ou claro, os textos se ajustam sozinhos)</span></div>
        <Swatches colors={bgPresets} value={theme.bg || null} fallback={PITOU_BG} label="Cor do fundo" defaultLabel="Fundo escuro do Pitou (padrão)" onPick={c => update({ bg: c })} />
        <div className="pt-field"><span>Estampa</span></div>
        <Choice options={backgroundPatterns} value={currentPattern} label="Estampa do fundo" onPick={(p: Pattern) => update({ pattern: p })}
          render={(key, text) => <><i className="pt-pattern-dot" data-delivery={isDeliveryPattern(key) ? "" : undefined} style={{ ...brandStyle(null, { bg: theme.bg, pattern: key }), ...deliveryPatternPreview(key, theme.bg) } as CSSProperties} aria-hidden="true" />{text}</>} />
        <div className="pt-field"><span>Imagem de fundo própria</span></div>
        <div className="pt-logo-drop" {...drop("fundo")}>
          <div className="pt-logo-box pt-bg-box" style={theme.bg_image ? { backgroundImage: `url("${theme.bg_image}")` } : undefined}>{!theme.bg_image && <ImageUp size={22} aria-hidden="true" />}</div>
          <div className="pt-stack pt-grow" style={{ gap: 8 }}>
            <p className="pt-small pt-muted">Envie uma foto da loja, de um prato ou uma textura da sua marca. A imagem fica atrás de tudo, com um véu da cor do fundo para manter os textos legíveis.</p>
            <div className="pt-row">
              <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={!!busy} onClick={() => files.fundo.current?.click()}><ImageUp size={16} /> {busy === "fundo" ? "Enviando…" : theme.bg_image ? "Trocar imagem" : "Enviar imagem"}</button>
              {theme.bg_image && <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={!!busy} onClick={() => remove("fundo")}><Trash2 size={16} /> Remover</button>}
            </div>
          </div>
          <input ref={files.fundo} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={ev => upload("fundo", ev.target.files?.[0])} />
        </div>
      </section>

      <section className="pt-card pt-stack" aria-labelledby="marca-estilo">
        <h3 id="marca-estilo">4. Fonte e formato</h3>
        <div className="pt-field"><span>Fonte dos títulos</span></div>
        {Object.keys(fonts).map(k => <BrandFont key={k} theme={{ font: k as FontKey }} />)}
        <Choice options={fontOptions} value={theme.font || "pitou"} label="Fonte" onPick={(f: FontKey) => update({ font: f })}
          render={(key, text) => <span style={{ fontFamily: fonts[key].display || "var(--font-display), Sora, sans-serif", fontSize: 17 }}>{text}</span>} />
        <div className="pt-field"><span>Cantos</span></div>
        <Choice options={cornerStyles} value={theme.corners || "round"} label="Cantos" onPick={(c: Corners) => update({ corners: c })}
          render={(key, text) => <><i className="pt-corner-dot" data-corner={key} aria-hidden="true" />{text}</>} />
      </section>

      <section className="pt-card pt-stack" aria-labelledby="marca-recado">
        <h3 id="marca-recado">5. Recado para o cliente</h3>
        <label className="pt-field"><span>Aparece na tela em que o cliente acompanha o pedido</span>
          <textarea value={message} maxLength={200} onChange={ev => { setMessage(ev.target.value); setSaved(""); }} placeholder="Ex.: Obrigado por pedir com a gente! Qualquer dúvida, chama no WhatsApp." />
        </label>
      </section>

      <div className="pt-card pt-stack pt-save-bar" data-dirty={dirty ? "" : undefined}>
        {saved && <p className="pt-success">{saved}</p>}
        {error && <p className="pt-error" role="alert">{error}</p>}
        <div className="pt-row">
          <button className="pt-btn" disabled={!!busy || !dirty} onClick={save}>{busy === "save" ? "Salvando…" : "Salvar marca"}</button>
          <span className="pt-small pt-muted">{dirty ? "Você está vendo uma prévia. Salve para os clientes verem." : "Tudo salvo."}</span>
        </div>
      </div>
    </div>

    <aside className="pt-preview" style={brandStyle(color, theme) as CSSProperties} aria-label="Prévia da tela do cliente">
      <p className="pt-preview-label">Prévia: o que o seu cliente vê</p>
      <div className="pt-brand-head">
        <BrandLogo logo={logo} name={e.name} size={40} />
        <div className="pt-grow"><h3>{e.name}</h3><p className="pt-small pt-muted">Pedido #1042 · 19:30</p></div>
        <span className="pt-icon-btn" aria-hidden="true"><Phone size={18} /></span>
      </div>
      <div className="pt-hero-card">
        <span className="pt-hero-kicker">Pedido #1042</span>
        <h1>Seu pedido saiu para entrega</h1>
        <p>Chega em cerca de 12 minutos.</p>
      </div>
      {message.trim() && <p className="pt-customer-note">{message.trim()}</p>}
      <div className="pt-card pt-stack" style={{ gap: 8 }}>
        <div className="pt-row"><span className="pt-badge on_route">Em rota</span><span className="pt-badge arrived">Código pronto</span></div>
        <p className="pt-small pt-muted">Rua das Flores, 50 · Centro</p>
      </div>
      <span className="pt-btn pt-btn-block" aria-hidden="true">Ver o cardápio</span>
    </aside>
  </div>;
}
