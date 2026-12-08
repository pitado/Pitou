"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { analyticsContext } from "../../lib/analytics-context.mjs";

const id = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || "";
const key = "pitou.analytics.consent.v1";
type Choice = "granted" | "denied";
let started = false;
let lastPath = "";
declare global {
  interface Window { dataLayer?: unknown[] }
}
function tag(..._args: unknown[]) { window.dataLayer?.push(arguments); }
function preference() {
  try { return localStorage.getItem(key); } catch { return null; }
}
function enabled() {
  return /^G-[A-Z0-9]+$/.test(id) && ["pitou.com.br", "www.pitou.com.br"].includes(location.hostname);
}
function measure(path: string) {
  if (!enabled() || preference() !== "granted") return;
  const fields = analyticsContext(location.href, document.referrer);
  if (!started) {
    window.dataLayer ??= [];
    tag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    tag("js", new Date());
    tag("config", id, { ...fields, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(script);
    started = true;
  }
  if (lastPath !== path) {
    lastPath = path;
    tag("set", fields);
    tag("event", "page_view", fields);
    if (path === "/demo") tag("event", "view_demo", fields);
  }
}
export function trackAccountEvent(event: "login" | "sign_up") {
  if (!started || preference() !== "granted") return;
  return new Promise<void>(resolve => {
    const timer = window.setTimeout(resolve, 350);
    tag("event", event, { method: "email", event_callback: () => { window.clearTimeout(timer); resolve(); } });
  });
}
export default function PitouAnalytics() {
  const path = usePathname();
  const [choice, setChoice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled()) return;
    setReady(true);
    setChoice(preference());
    const sync = (e: StorageEvent) => { if (e.key === key || e.key === null) location.reload(); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => { if (path && choice === "granted") measure(path); }, [path, choice]);
  function save(value: Choice) {
    try { localStorage.setItem(key, value); } catch { setOpen(false); setChoice("denied"); return; }
    if (value === "denied" && started) {
      Reflect.set(window, "ga-disable-" + id, true);
      for (const cookie of document.cookie.split(";")) {
        const name = cookie.split("=")[0].trim();
        if (/^_ga(?:_|$)/.test(name)) {
          for (const domain of ["", "; Domain=pitou.com.br", "; Domain=" + location.hostname])
            document.cookie = name + "=; Max-Age=0; Path=/" + domain;
        }
      }
      location.reload();
    }
    setChoice(value);
    setOpen(false);
  }
  if (!ready) return null;
  if (choice && !open) return <button type="button" onClick={() => setOpen(true)}>Preferências de cookies</button>;
  return <aside className="pitou-cookie-consent" aria-label="Preferências de cookies" style={{ position: "fixed", zIndex: 1000, bottom: 12, left: 12, right: 12, maxWidth: 460, background: "#fff", color: "#17211a", padding: 16, borderRadius: 12, boxShadow: "0 3px 24px #0003" }}>
    <p>Permitir que o Google Analytics use cookies para medir visitas, campanhas e uso do Pitou? Você pode mudar sua escolha em Preferências de cookies.</p>
    <button type="button" onClick={() => save("denied")}>Recusar</button>{" "}
    <button type="button" onClick={() => save("granted")}>Permitir</button>
  </aside>;
}
