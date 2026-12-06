"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Bike, ChevronRight, ClipboardList, Gift, History, LayoutGrid, LogOut, MenuSquare, Palette, Settings } from "lucide-react";
import { useInApp } from "../components/nativeApp";
import BrandLogo from "../components/BrandLogo";
import BrandFont from "../components/BrandFont";
import { brandStyle, type Theme } from "../../lib/brand";
import { api, ApiError } from "../components/client";
import type { Overview } from "./types";
import { can, type Permission } from "../../lib/roles";
import OrdersTab from "./OrdersTab";
import HistoryTab from "./HistoryTab";
import CouriersTab from "./CouriersTab";
import CustomersTab from "./CustomersTab";
import MenuTab from "./MenuTab";
import AccountTab from "./AccountTab";
import BrandTab from "./BrandTab";
import Subscription from "./Subscription";

const tabs = [
  { id: "pedidos", label: "Pedidos", icon: ClipboardList, need: "orders" },
  { id: "historico", label: "Histórico", icon: History, need: "orders" },
  { id: "entregadores", label: "Entregadores", icon: Bike, need: "manage" },
  { id: "clientes", label: "Clientes e cashback", icon: Gift, need: "manage" },
  { id: "cardapio", label: "Cardápio digital", icon: MenuSquare, need: "manage" },
  { id: "marca", label: "Sua marca", icon: Palette, need: "manage" },
  { id: "conta", label: "Conta e plano", icon: Settings, need: "orders" },
] as const satisfies readonly { id: string; label: string; need: Permission; icon: unknown }[];
type Tab = (typeof tabs)[number]["id"];
const POLL_MS = 8000;
/** No app, estas ficam na barra de baixo; o resto vai para "Mais". */
const APP_BAR_TABS: readonly Tab[] = ["pedidos", "historico", "entregadores", "cardapio"];

export default function Panel() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("pedidos");
  const [blocked, setBlocked] = useState(false);
  const loading = useRef(false);
  // Aparência em edição na aba "Sua marca" (null = usar a salva).
  const [live, setLive] = useState<{ color: string | null; theme: Theme } | null>(null);
  const inApp = useInApp();
  const [moreOpen, setMoreOpen] = useState(false);

  // No app, o botão voltar do Android fecha a folha "Mais".
  useEffect(() => {
    if (!moreOpen) return;
    history.pushState({ ptMore: 1 }, "", location.href);
    const onPop = () => setMoreOpen(false);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [moreOpen]);
  function closeMore() { if (history.state?.ptMore) history.back(); else setMoreOpen(false); }

  const refresh = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      setData(await api<Overview>("/api/painel"));
      setError("");
      setBlocked(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { location.replace("/entrar"); return; }
      if (err instanceof ApiError && err.status === 402) { setBlocked(true); setData(null); setError(""); return; }
      setError((err as Error).message);
    } finally { loading.current = false; }
  }, []);

  useEffect(() => {
    const fromHash = location.hash.slice(1) as Tab;
    if (tabs.some(t => t.id === fromHash)) setTab(fromHash);
    // Volta do Mercado Pago: abre "Conta e plano", onde a assinatura é confirmada.
    if (new URLSearchParams(location.search).has("assinatura")) setTab("conta");
    refresh();
    const timer = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh]);

  function choose(next: Tab) {
    setTab(next);
    window.scrollTo({ top: 0 });
    history.replaceState(null, "", "#" + next);
  }

  async function logout() {
    await api("/api/auth/logout", { body: {} }).catch(() => {});
    location.replace("/entrar");
  }

  const role = data?.user.role;
  // Enquanto carrega, mostra só o que qualquer pessoa da equipe vê.
  const visible = tabs.filter(t => can(role ?? "staff", t.need));
  const current = visible.some(t => t.id === tab) ? tab : "pedidos";
  const label = (t: (typeof tabs)[number]) => t.id === "conta" && role && !can(role, "owner") ? "Minha conta" : t.label;
  const look = live ?? { color: data?.establishment.brand_color ?? null, theme: data?.establishment.theme ?? {} };
  const barTabs = visible.filter(t => APP_BAR_TABS.includes(t.id));
  const moreTabs = visible.filter(t => !APP_BAR_TABS.includes(t.id));
  const inMore = moreTabs.some(t => t.id === current);
  const currentTab = visible.find(t => t.id === current);
  const appChrome = inApp && <>
    <header className="pt-appbar">
      <BrandLogo logo={data?.establishment.logo_url} name={data?.establishment.name} size={34} />
      <div className="pt-appbar-text">
        <small>{data?.establishment.name || "Pitou"}</small>
        <b>{currentTab ? label(currentTab) : "Painel"}</b>
      </div>
    </header>
    {!blocked && <nav className="pt-appnav" aria-label="Seções do painel">
      {barTabs.map(t => <button key={t.id} type="button" aria-current={current === t.id ? "page" : undefined} onClick={() => choose(t.id)}>
        <span><t.icon size={22} aria-hidden="true" /></span>{t.id === "cardapio" ? "Cardápio" : label(t)}
      </button>)}
      <button type="button" aria-current={inMore ? "page" : undefined} aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}>
        <span><LayoutGrid size={22} aria-hidden="true" /></span>Mais
      </button>
    </nav>}
    {moreOpen && <div className="pt-sheet-wrap" onClick={closeMore}>
      <div className="pt-sheet" role="dialog" aria-label="Mais opções" onClick={e => e.stopPropagation()}>
        <i className="pt-sheet-grip" aria-hidden="true" />
        <div className="pt-sheet-who">
          <BrandLogo logo={data?.establishment.logo_url} name={data?.establishment.name} size={44} />
          <span><b>{data?.establishment.name}</b><small>{data?.user.email}</small></span>
        </div>
        <ul>
          {moreTabs.map(t => <li key={t.id}><button type="button" onClick={() => { setMoreOpen(false); if (history.state?.ptMore) history.back(); choose(t.id); }}>
            <span className="pt-sheet-ic"><t.icon size={20} aria-hidden="true" /></span>{label(t)}<ChevronRight size={18} aria-hidden="true" />
          </button></li>)}
          <li><button type="button" className="pt-sheet-out" onClick={logout}>
            <span className="pt-sheet-ic"><LogOut size={20} aria-hidden="true" /></span>Sair da conta
          </button></li>
        </ul>
      </div>
    </div>}
  </>;
  return <div className={inApp ? "pt pt-appshell" : "pt"} style={brandStyle(look.color, look.theme) as CSSProperties}>
    <BrandFont theme={look.theme} />
    {appChrome}
    {!inApp && <header className="pt-top">
      <div className="pt-top-inner">
        <a href="/painel" aria-label={(data?.establishment.name || "Pitou") + ", painel"}><BrandLogo logo={data?.establishment.logo_url} name={data?.establishment.name} size={34} /></a>
        <span className="pt-top-name">{data?.establishment.name}</span>
        <button className="pt-btn pt-btn-light pt-btn-sm" style={{ marginLeft: "auto" }} onClick={logout}><LogOut size={16} aria-hidden="true" /> Sair</button>
      </div>
      {!blocked && <nav className="pt-tabs" role="tablist" aria-label="Seções do painel">
        {visible.map(t => <button key={t.id} role="tab" className="pt-tab" aria-selected={current === t.id} onClick={() => choose(t.id)}>
          <t.icon size={17} aria-hidden="true" /> {label(t)}
        </button>)}
      </nav>}
    </header>}
    <main className="pt-main">
      {error && <p className="pt-error" role="alert">{error}</p>}
      {blocked && <Subscription blocked onChange={refresh} />}
      {data?.access.reason === "trial" && current !== "conta" && !(inApp && current !== "pedidos") && can(role, "owner") && <p className="pt-card pt-small pt-trial-note">
        Teste grátis até {new Date(data.access.trialEndsAt || "").toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. <a href="#conta" onClick={e => { e.preventDefault(); choose("conta"); }}>Assine em Conta e plano</a> para continuar depois disso.
      </p>}
      {blocked ? null : !data ? !error && <p className="pt-muted">Carregando o painel…</p> : <div key={current} className="pt-screen">
        {current === "pedidos" && <OrdersTab data={data} refresh={refresh} goTo={choose} />}
        {current === "historico" && <HistoryTab couriers={data.couriers} />}
        {current === "entregadores" && <CouriersTab data={data} refresh={refresh} />}
        {current === "clientes" && <CustomersTab data={data} refresh={refresh} />}
        {current === "cardapio" && <MenuTab data={data} refresh={refresh} />}
        {current === "marca" && <BrandTab data={data} refresh={refresh} onLive={setLive} />}
        {current === "conta" && <AccountTab data={data} refresh={refresh} />}
      </div>}
    </main>
  </div>;
}
