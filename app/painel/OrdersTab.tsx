"use client";

import { nativeApp, readClipboardText, useInApp } from "../components/nativeApp";
import { can } from "../../lib/roles";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle, Bell, BellOff, Check, ClipboardPaste, Clock, Columns3, Copy, List, Map as MapIcon, MessageCircle, Pencil, Plus, RotateCcw, Search,
  ShieldCheck, SlidersHorizontal, Target, X,
} from "lucide-react";
import LiveMap from "../components/LiveMap";
import FleetMap, { type FleetCourier, type FleetStop } from "../components/FleetMap";
import { customerPhone, parseMoney } from "../../lib/cashback";
import { parseOrderText, parsedFieldCount } from "../../lib/orderText";
import {
  actorLabel, ago, amountToCharge, api, brl, minutesSince, paymentLabel, paymentText, phone, statusLabel, time, toPoint, whatsappUrl,
} from "../components/client";
import type { Courier, MenuOrder, Order, Overview } from "./types";

type Props = { data: Overview; refresh: () => Promise<void>; goTo: (tab: "entregadores") => void };
type View = "lista" | "quadro" | "mapa";
type Filter = "todos" | "sem" | "atrasados" | "pronto";
type Draft = {
  customer_name?: string; customer_phone?: string; destination?: string; notes?: string; total_amount?: string;
  delivery_fee?: string; payment_method?: string; change_for?: string; courier_id?: string;
  /** Mensagem colada fora do formulário (Ctrl+V na aba): o formulário abre com ela já lida. */
  pasted?: string;
  /** Pedido do cardápio digital sendo aceito. */
  menu_order_id?: string;
};

const active = (o: Order) => o.status === "preparing" || o.status === "on_route" || o.status === "arrived";
const trackingUrl = (o: Pick<Order, "tracking_token">) => (typeof window === "undefined" ? "" : location.origin) + "/acompanhar/" + o.tracking_token;
const columns = [
  { status: "preparing", title: "Em preparo" },
  { status: "on_route", title: "Em rota" },
  { status: "arrived", title: "No destino" },
] as const;
const store = (key: string, value?: string) => {
  try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { /* navegador sem armazenamento */ }
  return null;
};

/** Situação do tempo de um pedido em andamento em relação à meta do estabelecimento. */
function clock(o: Order, target: number, now: number) {
  const minutes = minutesSince(o.created_at, now);
  const level = !active(o) ? "done" : minutes > target ? "late" : minutes >= target * .75 ? "warn" : "ok";
  return { minutes, level, pct: Math.min(100, Math.round(minutes / target * 100)) };
}

/** Resumo do pedido para mandar ao entregador pelo WhatsApp. */
function summary(o: Order) {
  const charge = o.payment_method === "pago" ? null : amountToCharge(o);
  return [
    `*Pedido ${o.number ? "#" + o.number : ""}* · ${o.customer_name}`,
    `📍 ${o.destination}`,
    o.customer_phone ? `📞 ${phone(o.customer_phone)}` : "",
    charge != null ? `💰 Cobrar ${brl(charge)}${o.payment_method ? " (" + paymentText(o) + ")" : ""}` : o.payment_method === "pago" ? "💰 Já pago" : "",
    o.notes ? `📝 ${o.notes}` : "",
  ].filter(Boolean).join("\n");
}

function beep() {
  try {
    const ctx = new AudioContext();
    [0, .18].forEach(at => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = 880; osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.setValueAtTime(.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(.25, ctx.currentTime + at + .02);
      gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + at + .15);
      osc.start(ctx.currentTime + at); osc.stop(ctx.currentTime + at + .16);
    });
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch { /* sem áudio */ }
}

export default function OrdersTab({ data, refresh, goTo }: Props) {
  const { orders, today, couriers, establishment } = data;
  const target = establishment.delivery_target_minutes || 45;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogId, setDialogId] = useState<string | null>(null);
  const [creating, setCreating] = useState<Draft | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [view, setView] = useState<View>("lista");
  const [filter, setFilter] = useState<Filter>("todos");
  const [courierFilter, setCourierFilter] = useState("");
  const [q, setQ] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(false);
  const [inApp, setInApp] = useState(false);
  const alerted = useRef<Set<string> | null>(null);
  // Layout de app: sem "Quadro" (precisa de tela larga), pedido abre em tela cheia e botão + flutuante.
  const app = useInApp();

  useEffect(() => {
    const v = store("pitou-pedidos-view");
    if (v === "lista" || v === "quadro" || v === "mapa") setView(v === "quadro" && /PitouAndroid/.test(navigator.userAgent) ? "lista" : v);
    const app = nativeApp();
    setInApp(Boolean(app?.startOrderAlerts));
    // No app Android, o alerta é do próprio app (toca com o app fechado e a tela bloqueada).
    setSound(app?.orderAlertsOn ? app.orderAlertsOn() : store("pitou-pedidos-som") === "1");
    const t = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { setNow(Date.now()); }, [orders]);

  // Atalho: tecla N abre um novo pedido.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test(el.tagName) || el.isContentEditable || document.querySelector("dialog[open]")) return;
      e.preventDefault(); setCreating({});
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  // Colar (Ctrl+V) uma mensagem de pedido em qualquer lugar da aba abre o Novo pedido já preenchido.
  useEffect(() => {
    const onPaste = (ev: ClipboardEvent) => {
      const el = ev.target instanceof Element ? ev.target : null;
      if (el?.closest("input, textarea, select, [contenteditable=true]") || document.querySelector("dialog[open]")) return;
      const value = ev.clipboardData?.getData("text") || "";
      if (value.length < 8 || parsedFieldCount(parseOrderText(value)) < 2) return;
      ev.preventDefault(); setCreating({ pasted: value });
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const activeOrders = orders.filter(active);
  const finished = orders.filter(o => !active(o));
  const late = activeOrders.filter(o => clock(o, target, now).level === "late");
  const unassigned = activeOrders.filter(o => !o.courier_id);
  const ready = activeOrders.filter(o => o.customer_ready);

  const menuOrders = data.menuOrders || [];
  // Alerta sonoro quando um pedido atrasa, o cliente avisa que está pronto ou chega pedido do cardápio.
  useEffect(() => {
    const keys = new Set([...late.map(o => "late:" + o.id), ...ready.map(o => "ready:" + o.id), ...menuOrders.map(o => "menu:" + o.id)]);
    if (alerted.current && sound && [...keys].some(k => !alerted.current!.has(k))) beep();
    alerted.current = keys;
  }, [late.map(o => o.id).join(), ready.map(o => o.id).join(), menuOrders.map(o => o.id).join(), sound]); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = (o: Order) => {
    if (courierFilter && (courierFilter === "none" ? o.courier_id : o.courier_id !== courierFilter)) return false;
    if (filter === "sem" && o.courier_id) return false;
    if (filter === "atrasados" && clock(o, target, now).level !== "late") return false;
    if (filter === "pronto" && !o.customer_ready) return false;
    const term = q.trim().toLowerCase();
    if (!term) return true;
    const digits = term.replace(/\D/g, "");
    return o.customer_name.toLowerCase().includes(term) || o.destination.toLowerCase().includes(term)
      || (digits && ((o.customer_phone || "").includes(digits) || String(o.number) === digits));
  };
  const shownActive = activeOrders.filter(matches);
  const shownFinished = filter === "todos" ? finished.filter(matches) : [];
  const selected = orders.find(o => o.id === selectedId) || shownActive[0] || shownFinished[0] || null;
  const dialogOrder = dialogId ? orders.find(o => o.id === dialogId) || null : null;
  const activeCouriers = couriers.filter(c => c.active);
  const ticket = today.delivered ? today.revenue / today.delivered : 0;
  const onTimePct = today.delivered ? Math.round(today.on_time / today.delivered * 100) : null;

  const [moreTools, setMoreTools] = useState(false);
  function chooseView(v: View) { setView(v); store("pitou-pedidos-view", v); }
  function toggleSound() {
    const next = !sound; setSound(next); store("pitou-pedidos-som", next ? "1" : "0"); if (next) beep();
    const app = nativeApp();
    if (app?.startOrderAlerts) { if (next) app.startOrderAlerts(); else app.stopOrderAlerts?.(); }
  }

  const chips: { id: Filter; label: string; count?: number; tone?: string }[] = [
    { id: "todos", label: "Todos", count: activeOrders.length },
    { id: "sem", label: "Sem entregador", count: unassigned.length, tone: unassigned.length ? "warn" : "" },
    { id: "atrasados", label: "Atrasados", count: late.length, tone: late.length ? "late" : "" },
    { id: "pronto", label: "Cliente pronto", count: ready.length },
  ];

  return <>
    {inApp && !sound && <div className="pt-card pt-app-alert">
      <Bell size={22} aria-hidden="true" />
      <div className="pt-grow"><b>Alerta de pedido novo</b><span>Toca mesmo com o app fechado.</span></div>
      <button className="pt-btn pt-btn-sm" onClick={toggleSound} aria-label="Ligar alerta de pedido novo">Ligar</button>
    </div>}
    <div className="pt-stats">
      <div className="pt-stat"><b>{today.active}</b><span>Em andamento</span></div>
      <div className="pt-stat"><b>{today.delivered}</b><span>Entregues hoje{!app && today.cancelled ? ` · ${today.cancelled} cancelado${today.cancelled > 1 ? "s" : ""}` : ""}</span></div>
      <div className="pt-stat"><b>{brl(today.revenue)}</b><span>Vendido hoje{!app && today.delivery_fees ? ` + ${brl(today.delivery_fees)} de entrega` : ""}</span></div>
      {!app && <>
        <div className="pt-stat"><b>{ticket ? brl(ticket) : "–"}</b><span>Ticket médio</span></div>
        <div className="pt-stat"><b>{today.avg_minutes != null ? today.avg_minutes + " min" : "–"}</b><span>Tempo médio{onTimePct != null ? ` · ${onTimePct}% no prazo` : ""}</span></div>
        <div className={"pt-stat" + (late.length ? " pt-stat-alert" : "")}><b>{late.length}</b><span>Atrasados agora</span></div>
      </>}
    </div>
    {activeCouriers.length === 0 && <div className="pt-notice pt-between">
      {can(data.user.role, "manage") ? <>
        <span>Cadastre seus entregadores para começar a enviar pedidos.</span>
        <button className="pt-btn pt-btn-sm" onClick={() => goTo("entregadores")}>Cadastrar entregadores</button>
      </> : <span>Nenhum entregador cadastrado ainda. Peça ao dono ou gerente para cadastrar.</span>}
    </div>}

    {menuOrders.length > 0 && <MenuInbox orders={menuOrders} establishmentName={establishment.name} refresh={refresh} onAccept={m => setCreating(fromMenuOrder(m))} />}

    <div className="pt-card pt-toolbar">
      <div className="pt-segment" role="tablist" aria-label="Forma de ver os pedidos">
        <button role="tab" aria-selected={view === "lista"} onClick={() => chooseView("lista")}><List size={16} aria-hidden="true" /> Lista</button>
        {!app && <button role="tab" aria-selected={view === "quadro"} onClick={() => chooseView("quadro")}><Columns3 size={16} aria-hidden="true" /> Quadro</button>}
        <button role="tab" aria-selected={view === "mapa"} onClick={() => chooseView("mapa")}><MapIcon size={16} aria-hidden="true" /> Mapa</button>
      </div>
      <div className="pt-search-row">
        <label className="pt-search"><Search size={16} aria-hidden="true" /><input type="search" placeholder={app ? "Buscar pedido" : "Buscar cliente, endereço, telefone ou nº"} value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar pedidos" /></label>
        {app && <button className="pt-icon-btn" aria-label="Mais filtros" aria-expanded={moreTools} onClick={() => setMoreTools(v => !v)}><SlidersHorizontal size={18} aria-hidden="true" />{courierFilter && <i className="pt-dot" />}</button>}
      </div>
      {(!app || moreTools) && <>
      <select className="pt-select-sm" value={courierFilter} onChange={e => setCourierFilter(e.target.value)} aria-label="Filtrar por entregador">
        <option value="">Todos os entregadores</option>
        <option value="none">Sem entregador</option>
        {couriers.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {can(data.user.role, "manage") ? <TargetEditor target={target} refresh={refresh} /> : <span className="pt-btn pt-btn-light pt-btn-sm" title="Tempo máximo até a entrega"><Target size={16} aria-hidden="true" /> Meta {target} min</span>}
      <button className="pt-btn pt-btn-light pt-btn-sm" onClick={toggleSound} aria-pressed={sound} title="Tocar um alerta quando um pedido atrasar ou o cliente avisar que está pronto">
        {sound ? <Bell size={16} aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />} {inApp ? (sound ? "Alerta de pedidos ligado" : "Ligar alerta de pedidos") : sound ? "Alerta ligado" : "Alerta desligado"}
      </button>
      </>}
      <button className={"pt-btn pt-btn-sm pt-toolbar-new" + (app ? " pt-fab" : "")} aria-label="Novo pedido" onClick={() => setCreating({})} title="Atalho: tecla N. Ou copie o pedido no WhatsApp e aperte Ctrl+V aqui."><Plus size={17} aria-hidden="true" /> Novo pedido</button>
      <div className="pt-chips" role="group" aria-label="Filtrar pedidos">
        {chips.filter(c => !app || c.id === "todos" || c.count || filter === c.id).map(c => <button key={c.id} className={"pt-chip " + (c.tone || "")} aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
          {c.label}{c.count != null && <b>{c.count}</b>}
        </button>)}
      </div>
    </div>

    {view === "lista" && <div className="pt-orders">
      <div className="pt-order-list">
        <p className="pt-section-label">Em andamento ({shownActive.length})</p>
        {shownActive.length === 0 && <div className="pt-card pt-empty">{activeOrders.length ? "Nenhum pedido com esse filtro." : "Nenhuma entrega em andamento."}</div>}
        {shownActive.map(o => <OrderItem key={o.id} order={o} target={target} now={now} current={!app && selected?.id === o.id} onClick={() => app ? setDialogId(o.id) : setSelectedId(o.id)} />)}
        {shownFinished.length > 0 && <p className="pt-section-label">Finalizados nas últimas 12 horas</p>}
        {shownFinished.map(o => <OrderItem key={o.id} order={o} target={target} now={now} current={!app && selected?.id === o.id} onClick={() => app ? setDialogId(o.id) : setSelectedId(o.id)} />)}
      </div>
      {app ? null : selected ? <OrderDetail key={selected.id} order={selected} data={data} now={now} refresh={refresh} onRepeat={d => setCreating(d)} />
        : <div className="pt-card pt-empty"><b>Nenhum pedido ainda</b><span>Crie o primeiro pedido para acompanhar a entrega em tempo real.</span></div>}
    </div>}

    {view === "quadro" && <div className="pt-board">
      {columns.map(col => {
        const list = shownActive.filter(o => o.status === col.status);
        return <section key={col.status} className="pt-board-col" aria-label={col.title}>
          <header><span className={"pt-badge " + col.status}>{col.title}</span><b>{list.length}</b></header>
          {list.length === 0 && <p className="pt-board-empty">Nada aqui.</p>}
          {list.map(o => <BoardCard key={o.id} order={o} data={data} target={target} now={now} refresh={refresh} onOpen={() => setDialogId(o.id)} />)}
        </section>;
      })}
      <section className="pt-board-col pt-board-done" aria-label="Finalizados">
        <header><span className="pt-badge delivered">Finalizados (12 h)</span><b>{shownFinished.length}</b></header>
        {shownFinished.length === 0 && <p className="pt-board-empty">Nada aqui.</p>}
        {shownFinished.slice(0, 30).map(o => <button key={o.id} className="pt-board-mini" onClick={() => setDialogId(o.id)}>
          <span className="pt-order-title">{o.number ? `#${o.number} · ` : ""}{o.customer_name}</span>
          <span className="pt-small pt-muted">{statusLabel[o.status]} {time(o.delivered_at || o.cancelled_at)}{o.courier_name ? " · " + o.courier_name : ""}</span>
        </button>)}
      </section>
    </div>}

    {view === "mapa" && <OperationMap data={data} orders={shownActive} target={target} now={now} onOpen={id => setDialogId(id)} />}

    {dialogOrder && <DetailDialog onClose={() => setDialogId(null)}>
      <OrderDetail order={dialogOrder} data={data} now={now} refresh={refresh} onRepeat={d => { setDialogId(null); setCreating(d); }} />
    </DetailDialog>}
    {creating && <NewOrderDialog data={data} initial={creating} onClose={() => setCreating(null)} onCreated={async id => {
      setCreating(null);
      await refresh();
      setSelectedId(id);
      setCreated(id);
    }} />}
    {created && <CreatedDialog order={orders.find(o => o.id === created) || null} establishmentName={establishment.name} onClose={() => setCreated(null)} />}
  </>;
}

const payWord: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão na entrega" };
const itemsText = (m: MenuOrder) => m.items.map(i => `${i.qty}x ${i.name}`).join(", ");
function fromMenuOrder(m: MenuOrder): Draft {
  return {
    menu_order_id: m.id, customer_name: m.customer_name, customer_phone: phone(m.customer_phone), destination: m.destination,
    total_amount: m.total.toFixed(2).replace(".", ","), notes: [itemsText(m), m.notes].filter(Boolean).join(" · ").slice(0, 300),
    payment_method: m.payment_method || undefined, change_for: m.change_for != null ? m.change_for.toFixed(2).replace(".", ",") : undefined,
  };
}

/** Pedidos que chegaram pelo cardápio digital e esperam o estabelecimento aceitar ou recusar. */
function MenuInbox({ orders, establishmentName, refresh, onAccept }: { orders: MenuOrder[]; establishmentName: string; refresh: () => Promise<void>; onAccept: (m: MenuOrder) => void }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState("");
  async function reject(m: MenuOrder) {
    setError("");
    try { await api(`/api/painel/menu-orders/${m.id}`, { method: "PATCH", body: { action: "reject" } }); setConfirming(null); await refresh(); }
    catch (err) { setError((err as Error).message); }
  }
  return <section className="pt-card pt-stack pt-inbox" aria-label="Pedidos do cardápio aguardando confirmação">
    <div className="pt-between"><h3><Bell size={17} aria-hidden="true" /> Pedidos do cardápio aguardando confirmação</h3><b className="pt-inbox-count">{orders.length}</b></div>
    {error && <p className="pt-error" role="alert">{error}</p>}
    {orders.map(m => <article key={m.id} className="pt-inbox-item">
      <div className="pt-inbox-info">
        <span className="pt-order-title">{m.customer_name} · {brl(m.total)}</span>
        <span className="pt-small">{itemsText(m)}</span>
        <span className="pt-small pt-muted">{m.destination} · {phone(m.customer_phone)} · {time(m.created_at)}{m.payment_method ? " · " + payWord[m.payment_method] + (m.change_for ? ` (troco p/ ${brl(m.change_for)})` : "") : ""}</span>
        {m.notes && <span className="pt-small pt-muted">Obs.: {m.notes}</span>}
      </div>
      <div className="pt-row">
        {confirming === m.id ? <>
          <button className="pt-btn pt-btn-danger pt-btn-sm" onClick={() => reject(m)}>Confirmar recusa</button>
          <a className="pt-btn pt-btn-light pt-btn-sm" target="_blank" rel="noreferrer" href={whatsappUrl(m.customer_phone, `Olá, ${m.customer_name}! Aqui é ${establishmentName}. Infelizmente não vamos conseguir atender seu pedido agora.`)}><MessageCircle size={15} aria-hidden="true" /> Avisar cliente</a>
          <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setConfirming(null)}>Voltar</button>
        </> : <>
          <button className="pt-btn pt-btn-sm" onClick={() => onAccept(m)}><Check size={15} aria-hidden="true" /> Aceitar</button>
          <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setConfirming(m.id)}>Recusar</button>
        </>}
      </div>
    </article>)}
  </section>;
}

function TargetEditor({ target, refresh }: { target: number; refresh: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(target));
  const [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault(); setError("");
    try { await api("/api/painel/settings", { method: "PATCH", body: { delivery_target_minutes: Number(value) } }); await refresh(); setEditing(false); }
    catch (err) { setError((err as Error).message); }
  }
  if (!editing) return <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => { setValue(String(target)); setEditing(true); }} title="Tempo máximo do pedido até a entrega. Depois disso ele aparece como atrasado.">
    <Target size={16} aria-hidden="true" /> Meta {target} min</button>;
  return <form className="pt-target-form" onSubmit={save}>
    <label className="pt-small" htmlFor="pt-target">Meta (min)</label>
    <input id="pt-target" className="pt-input" type="number" min={10} max={240} value={value} onChange={e => setValue(e.target.value)} autoFocus />
    <button className="pt-btn pt-btn-sm">Salvar</button>
    <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setEditing(false)}>Cancelar</button>
    {error && <span className="pt-error pt-small">{error}</span>}
  </form>;
}

function Elapsed({ order, target, now }: { order: Order; target: number; now: number }) {
  const c = clock(order, target, now);
  if (c.level === "done") return null;
  return <span className={"pt-elapsed " + c.level} title={`Pedido feito há ${c.minutes} min. Meta: ${target} min.`}>
    {c.level === "late" ? <AlertTriangle size={13} aria-hidden="true" /> : <Clock size={13} aria-hidden="true" />} {c.minutes} min
  </span>;
}

function OrderItem({ order: o, current, onClick, target, now }: { order: Order; current: boolean; onClick: () => void; target: number; now: number }) {
  const late = clock(o, target, now).level === "late";
  return <button className={"pt-order-item" + (late ? " is-late" : "")} aria-current={current} onClick={onClick}>
    <div className="pt-between">
      <span className="pt-order-title">{o.number ? `#${o.number} · ` : ""}{o.customer_name}</span>
      <span className="pt-row" style={{ gap: 6, flexWrap: "nowrap" }}>
        <Elapsed order={o} target={target} now={now} />
        <span className={"pt-badge " + o.status}>{o.status === "delivered" && o.code_verified && <ShieldCheck size={13} aria-label="Verificada com código" />}{statusLabel[o.status]}</span>
      </span>
    </div>
    <span className="pt-order-address">{o.destination}</span>
    <span className="pt-row pt-small pt-muted">
      <span>{time(o.created_at)}</span>
      <span>{o.courier_name ? "· " + o.courier_name : <span className="pt-warn-text">· sem entregador</span>}</span>
      {o.total_amount != null && <span>· {brl(o.total_amount)}</span>}
      {o.payment_method && <span>· {paymentLabel[o.payment_method]}</span>}
      {o.customer_ready && active(o) && <span className="pt-ready-text">· cliente pronto</span>}
    </span>
  </button>;
}

function useOrderActions(o: Order, refresh: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function act(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try { await api(`/api/painel/orders/${o.id}`, { method: "PATCH", body }); await refresh(); return true; }
    catch (err) { setError((err as Error).message); return false; }
    finally { setBusy(false); }
  }
  return { busy, error, act };
}

function CourierSelect({ value, couriers, disabled, onChange, label = "Escolha o entregador" }: { value: string; couriers: Courier[]; disabled?: boolean; onChange: (id: string) => void; label?: string }) {
  return <select value={value} disabled={disabled} onChange={ev => onChange(ev.target.value)} aria-label="Entregador">
    <option value="">{label}</option>
    {couriers.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}{c.active_orders ? ` (${c.active_orders} em andamento)` : " (livre)"}</option>)}
  </select>;
}

function BoardCard({ order: o, data, target, now, refresh, onOpen }: { order: Order; data: Overview; target: number; now: number; refresh: () => Promise<void>; onOpen: () => void }) {
  const { busy, error, act } = useOrderActions(o, refresh);
  const late = clock(o, target, now).level === "late";
  const charge = o.payment_method === "pago" ? null : amountToCharge(o);
  return <article className={"pt-board-card" + (late ? " is-late" : "")}>
    <button className="pt-board-open" onClick={onOpen}>
      <span className="pt-between" style={{ flexWrap: "nowrap" }}>
        <span className="pt-order-title">{o.number ? `#${o.number} · ` : ""}{o.customer_name}</span>
        <Elapsed order={o} target={target} now={now} />
      </span>
      <span className="pt-order-address">{o.destination}</span>
      <span className="pt-row pt-small pt-muted" style={{ gap: 6 }}>
        <span>{[charge != null ? brl(charge) : "", o.payment_method ? paymentLabel[o.payment_method] : ""].filter(Boolean).join(" · ")}</span>
        {o.customer_ready && <span className="pt-ready-text">· cliente pronto</span>}
      </span>
    </button>
    {o.status === "preparing"
      ? <div className="pt-field pt-board-assign"><CourierSelect value={o.courier_id || ""} couriers={data.couriers} disabled={busy} onChange={id => act({ action: "assign", courier_id: id || null })} /></div>
      : <p className="pt-small pt-muted">{o.courier_name || "Sem entregador"}{o.location_at ? ` · GPS ${ago(o.location_at, now)}` : ""}</p>}
    {error && <p className="pt-error pt-small" role="alert">{error}</p>}
    <div className="pt-row" style={{ gap: 6 }}>
      {o.status === "preparing" && <button className="pt-btn pt-btn-sm" disabled={busy || !o.courier_id} onClick={() => act({ action: "status", status: "on_route" })}>Saiu para entrega</button>}
      {o.status === "on_route" && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "status", status: "arrived" })}>Chegou</button>}
      {o.status !== "preparing" && <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => act({ action: "status", status: "delivered" })}><Check size={15} aria-hidden="true" /> Entregue</button>}
    </div>
  </article>;
}

function OperationMap({ data, orders, target, now, onOpen }: { data: Overview; orders: Order[]; target: number; now: number; onOpen: (id: string) => void }) {
  const e = data.establishment;
  const fleet = useMemo<FleetCourier[]>(() => data.couriers.filter(c => c.active).flatMap(c => {
    const own = orders.find(o => o.courier_id === c.id && toPoint(o.latitude, o.longitude));
    const point = own ? toPoint(own.latitude, own.longitude) : toPoint(c.last_latitude, c.last_longitude);
    if (!point || !c.last_seen || now - new Date(c.last_seen).getTime() > 3 * 3600000) return [];
    const stale = now - new Date(c.last_seen).getTime() > 10 * 60000;
    return [{ id: c.id, name: c.name, point, state: c.active_orders ? "route" : stale ? "stale" : "free", detail: `${c.active_orders ? c.active_orders + " em andamento" : "livre"} · visto ${ago(c.last_seen, now)}` }];
  }), [data.couriers, orders, now]);
  const stops = useMemo<FleetStop[]>(() => orders.flatMap(o => {
    const p = toPoint(o.destination_latitude, o.destination_longitude);
    return p ? [{ id: o.id, label: `#${o.number ?? ""} ${o.customer_name}`, point: p, late: clock(o, target, now).level === "late" }] : [];
  }), [orders, target, now]);
  const storePoint = toPoint(e.latitude, e.longitude);
  const noPin = orders.filter(o => !toPoint(o.destination_latitude, o.destination_longitude));
  return <div className="pt-opmap">
    <FleetMap couriers={fleet} stops={stops} store={storePoint} logo={e.logo_url} height={520}
      emptyText="Quando os entregadores compartilharem o GPS ou os clientes confirmarem a localização, eles aparecem aqui." />
    <aside className="pt-card pt-stack">
      <h3>Na rua agora</h3>
      <div className="pt-legend pt-small">
        <span><i className="route" /> Em rota</span><span><i className="free" /> Livre</span><span><i className="stale" /> Sem sinal recente</span><span><i className="dest" /> Destino</span>
      </div>
      {orders.length === 0 && <p className="pt-muted pt-small">Nenhum pedido em andamento.</p>}
      <ul className="pt-plain-list">
        {orders.map(o => <li key={o.id}><button className="pt-link-row" onClick={() => onOpen(o.id)}>
          <span><b>#{o.number ?? "–"}</b> {o.customer_name}<small className="pt-muted"> · {o.courier_name || "sem entregador"}</small></span>
          <Elapsed order={o} target={target} now={now} />
        </button></li>)}
      </ul>
      {noPin.length > 0 && <p className="pt-small pt-muted">{noPin.length} destino{noPin.length > 1 ? "s" : ""} sem ponto no mapa: o cliente ainda não confirmou a localização no link.</p>}
    </aside>
  </div>;
}

function DetailDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="pt-dialog pt-dialog-wide" onClose={onClose} onClick={e => { if (e.target === ref.current) ref.current?.close(); }}>
    <div className="pt-dialog-body">
      <div className="pt-between"><span /><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={18} /></button></div>
      {children}
    </div>
  </dialog>;
}

function OrderDetail({ order: o, data, now, refresh, onRepeat }: { order: Order; data: Overview; now: number; refresh: () => Promise<void>; onRepeat: (d: Draft) => void }) {
  const { busy, error, act } = useOrderActions(o, refresh);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [copied, setCopied] = useState("");
  const [editing, setEditing] = useState(false);
  const [updates, setUpdates] = useState<{ status: string; actor_type: string; created_at: string }[]>([]);
  const e = data.establishment;
  const target = e.delivery_target_minutes || 45;
  const courierPoint = toPoint(o.latitude, o.longitude);
  const destination = toPoint(o.destination_latitude, o.destination_longitude);
  const storePoint = toPoint(e.latitude, e.longitude);
  const isActive = active(o);
  const url = trackingUrl(o);
  const gpsAge = o.location_at ? Math.round((now - new Date(o.location_at).getTime()) / 1000) : null;
  const c = clock(o, target, now);
  const charge = o.payment_method === "pago" ? null : amountToCharge(o);
  const total = o.delivered_at ? Math.round((new Date(o.delivered_at).getTime() - new Date(o.created_at).getTime()) / 60000) : null;

  useEffect(() => {
    api<{ updates: typeof updates }>(`/api/painel/orders/${o.id}`).then(r => setUpdates(r.updates)).catch(() => {});
  }, [o.id, o.updated_at, o.status, o.customer_ready]);

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2000); } catch { /* sem permissão */ }
  }

  return <section className="pt-detail" aria-label="Detalhes do pedido">
    <div className="pt-card pt-stack">
      <div className="pt-between">
        <h2>{o.number ? `Pedido #${o.number}` : "Pedido"} · {o.customer_name}</h2>
        <span className="pt-row" style={{ gap: 6 }}>
          {isActive && <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" /> Editar</button>}
          <span className={"pt-badge " + o.status}>{statusLabel[o.status]}</span>
        </span>
      </div>
      {isActive && <div className={"pt-progress " + c.level} role="img" aria-label={`Há ${c.minutes} de ${target} minutos da meta`}>
        <div className="pt-between pt-small"><span>{c.level === "late" ? `Atrasado: ${c.minutes - target} min além da meta` : `Pedido feito há ${c.minutes} min`}</span><span className="pt-muted">Meta {target} min</span></div>
        <div className="pt-progress-bar"><i style={{ width: c.pct + "%" }} /></div>
      </div>}
      {isActive && <LiveMap courier={o.status !== "preparing" ? courierPoint : null} destination={destination} store={storePoint} logo={e.logo_url}
        routeToken={o.status !== "preparing" ? o.tracking_token : null}
        updatedAt={o.status !== "preparing" ? o.location_at : null}
        emptyText={o.status === "preparing" ? "O mapa aparece quando o entregador sair com o pedido." : "Aguardando o GPS do entregador. Peça para ele abrir o link e tocar em Compartilhar localização."} />}
      {isActive && o.status !== "preparing" && <p className="pt-small pt-muted">
        {courierPoint ? `GPS do entregador atualizado há ${gpsAge}s.` : "O entregador ainda não está compartilhando a localização."}
        {!destination && " O cliente ainda não confirmou a localização no link, então a previsão de chegada pode não aparecer."}
      </p>}
      {o.customer_ready && isActive && <p className="pt-success">O cliente avisou que está pronto para receber.</p>}
      {(o.status === "on_route" || o.status === "arrived") && <div className="pt-code-note">
        <span className="pt-code-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
        <span><b>Entrega com código</b><small>O cliente diz 4 dígitos ao entregador, que digita o código para concluir. Você vê aqui quando for confirmado.</small></span>
      </div>}
      {o.status === "delivered" && (o.code_verified
        ? <div className="pt-code-note pt-code-ok"><span className="pt-code-icon"><ShieldCheck size={18} aria-hidden="true" /></span><span><b>Entrega verificada</b><small>Código confirmado pelo cliente na hora da entrega.</small></span></div>
        : <p className="pt-notice">Concluída sem o código de entrega.</p>)}
      <dl className="pt-kv">
        <dt>Endereço</dt><dd>{o.destination}</dd>
        {o.customer_phone && <><dt>Telefone</dt><dd><a href={"tel:" + o.customer_phone}>{phone(o.customer_phone)}</a></dd></>}
        {o.total_amount != null && <><dt>Pedido</dt><dd>{brl(o.total_amount)}{o.cashback_used > 0 && ` (cliente usou ${brl(o.cashback_used)} de cashback)`}</dd></>}
        {o.delivery_fee != null && o.delivery_fee > 0 && <><dt>Entrega</dt><dd>{brl(o.delivery_fee)}</dd></>}
        {charge != null && <><dt>Cobrar</dt><dd><b>{brl(charge)}</b></dd></>}
        {o.payment_method && <><dt>Pagamento</dt><dd>{paymentText(o)}</dd></>}
        {o.status === "delivered" && o.cashback_earned > 0 && <><dt>Cashback</dt><dd>{brl(o.cashback_earned)} creditado ao cliente</dd></>}
        {o.notes && <><dt>Observações</dt><dd>{o.notes}</dd></>}
        <dt>Criado</dt><dd>{time(o.created_at)}{total != null && ` · entregue em ${total} min`}</dd>
      </dl>
      {o.status === "preparing" ? <label className="pt-field"><span>Entregador</span>
        <CourierSelect value={o.courier_id || ""} couriers={data.couriers} disabled={busy} onChange={id => act({ action: "assign", courier_id: id || null })} /></label>
        : <dl className="pt-kv"><dt>Entregador</dt><dd>{o.courier_name || "–"}</dd></dl>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      {isActive && <div className="pt-row">
        {o.status === "preparing" && <button className="pt-btn" disabled={busy || !o.courier_id} onClick={() => act({ action: "status", status: "on_route" })}>Saiu para entrega</button>}
        {o.status === "on_route" && <button className="pt-btn pt-btn-light" disabled={busy} onClick={() => act({ action: "status", status: "arrived" })}>Chegou ao destino</button>}
        {o.status !== "preparing" && <button className="pt-btn pt-btn-green" disabled={busy} onClick={() => act({ action: "status", status: "delivered" })}><Check size={17} aria-hidden="true" /> Marcar como entregue</button>}
        {!confirmCancel ? <button className="pt-btn pt-btn-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancelar pedido</button>
          : <><button className="pt-btn pt-btn-danger" disabled={busy} onClick={async () => { await act({ action: "status", status: "cancelled" }); setConfirmCancel(false); }}>Confirmar cancelamento</button>
            <button className="pt-btn pt-btn-light" onClick={() => setConfirmCancel(false)}>Voltar</button></>}
      </div>}
      <div className="pt-row">
        {o.courier_phone && isActive && <a className="pt-btn pt-btn-light pt-btn-sm" target="_blank" rel="noreferrer" href={whatsappUrl(o.courier_phone, summary(o))}><MessageCircle size={15} aria-hidden="true" /> Mandar para {o.courier_name?.split(" ")[0]}</a>}
        <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => copy(summary(o), "resumo")}>{copied === "resumo" ? <Check size={15} /> : <Copy size={15} />} {copied === "resumo" ? "Copiado" : "Copiar resumo"}</button>
        {!isActive && <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => onRepeat({
          customer_name: o.customer_name, customer_phone: o.customer_phone || "", destination: o.destination, notes: o.notes || "",
          total_amount: o.total_amount != null ? String(o.total_amount).replace(".", ",") : "", delivery_fee: o.delivery_fee != null ? String(o.delivery_fee).replace(".", ",") : "",
          payment_method: (o.payment_method as Draft["payment_method"]) || undefined,
        })}><RotateCcw size={15} aria-hidden="true" /> Repetir pedido</button>}
      </div>
    </div>
    {isActive && <div className="pt-card pt-stack">
      <h3>Link de acompanhamento do cliente</h3>
      <div className="pt-copy">
        <input className="pt-input" readOnly value={url} aria-label="Link do cliente" onFocus={ev => ev.currentTarget.select()} />
        <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => copy(url, "link")}>{copied === "link" ? <Check size={16} /> : <Copy size={16} />} {copied === "link" ? "Copiado" : "Copiar"}</button>
      </div>
      {o.customer_phone && <a className="pt-btn pt-btn-blue" target="_blank" rel="noreferrer"
        href={whatsappUrl(o.customer_phone, `Olá, ${o.customer_name}! Acompanhe seu pedido de ${e.name} em tempo real: ${url}`)}>
        <MessageCircle size={17} aria-hidden="true" /> Enviar pelo WhatsApp</a>}
    </div>}
    {updates.length > 0 && <div className="pt-card pt-stack">
      <h3>Linha do tempo</h3>
      <ol className="pt-timeline">
        {updates.map((u, i) => <li key={i}><time>{time(u.created_at)}</time><span>{statusLabel[u.status] || u.status} <span className="pt-muted">· {actorLabel[u.actor_type] || u.actor_type}</span></span></li>)}
      </ol>
    </div>}
    {editing && <EditOrderDialog order={o} onClose={() => setEditing(false)} onSaved={async () => { setEditing(false); await refresh(); }} />}
  </section>;
}

function PaymentFields({ method, setMethod, changeFor, setChangeFor, fee, setFee }: {
  method: string; setMethod: (v: string) => void; changeFor: string; setChangeFor: (v: string) => void; fee: string; setFee: (v: string) => void;
}) {
  return <>
    <div className="pt-field"><span>Pagamento</span>
      <div className="pt-chips" role="radiogroup" aria-label="Forma de pagamento">
        {Object.entries(paymentLabel).map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={method === id} className="pt-chip" aria-pressed={method === id} onClick={() => setMethod(method === id ? "" : id)}>{label}</button>)}
      </div>
      <input type="hidden" name="payment_method" value={method} />
    </div>
    <div className="pt-form-grid">
      <label className="pt-field"><span>Taxa de entrega (R$)</span><input name="delivery_fee" inputMode="decimal" placeholder="0,00" value={fee} onChange={e => setFee(e.target.value)} /></label>
      {method === "dinheiro" && <label className="pt-field"><span>Troco para (R$)</span><input name="change_for" inputMode="decimal" placeholder="Ex.: 100,00" value={changeFor} onChange={e => setChangeFor(e.target.value)} /></label>}
    </div>
  </>;
}

function EditOrderDialog({ order: o, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState(o.payment_method || "");
  const [changeFor, setChangeFor] = useState(o.change_for != null ? String(o.change_for).replace(".", ",") : "");
  const [fee, setFee] = useState(o.delivery_fee != null ? String(o.delivery_fee).replace(".", ",") : "");
  useEffect(() => { ref.current?.showModal(); }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try { await api(`/api/painel/orders/${o.id}`, { method: "PATCH", body: { action: "edit", ...form } }); onSaved(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }
  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <form onSubmit={submit}>
      <div className="pt-between"><h2>Editar pedido {o.number ? "#" + o.number : ""}</h2><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
      <label className="pt-field"><span>Nome do cliente</span><input name="customer_name" required minLength={2} maxLength={90} defaultValue={o.customer_name} /></label>
      <label className="pt-field"><span>Telefone</span><input name="customer_phone" inputMode="tel" defaultValue={o.customer_phone || ""} /></label>
      <label className="pt-field"><span>Endereço de entrega</span><input name="destination" required minLength={5} maxLength={240} defaultValue={o.destination} /></label>
      <PaymentFields method={method} setMethod={setMethod} changeFor={changeFor} setChangeFor={setChangeFor} fee={fee} setFee={setFee} />
      <label className="pt-field"><span>Observações</span><textarea name="notes" maxLength={300} defaultValue={o.notes || ""} /></label>
      <p className="pt-small pt-muted">O valor do pedido não muda aqui por causa do cashback. Se ele mudou, cancele e crie de novo.</p>
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block" disabled={busy}>{busy ? "Salvando…" : "Salvar alterações"}</button>
    </form>
  </dialog>;
}

type Customer = {
  id: string; name: string | null; phone?: string; cashback_balance: number; orders?: number;
  last_destination?: string | null; last_latitude?: number | null; last_longitude?: number | null;
};
const moneyText = (v: number | null) => v == null ? "" : v.toFixed(2).replace(".", ",");

function NewOrderDialog({ data, initial, onClose, onCreated }: { data: Overview; initial: Draft; onClose: () => void; onCreated: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const lookupVersion = useRef(0);
  const lastPhone = useRef<string | null>(null);
  const [pasting, setPasting] = useState(Boolean(initial.pasted));
  const [pasted, setPasted] = useState(initial.pasted || "");
  const [filled, setFilled] = useState<string[] | null>(null);
  const [suggestions, setSuggestions] = useState<Customer[]>([]);
  const [suggestFor, setSuggestFor] = useState<"phone" | "name" | null>(null);
  const suggestVersion = useRef(0);
  const [point, setPoint] = useState<{ address: string; lat: number; lng: number } | null>(null);
  const typedDestination = useRef(false);
  const [f, setF] = useState(() => ({
    customer_phone: initial.customer_phone || "", customer_name: initial.customer_name || "", destination: initial.destination || "",
    total_amount: initial.total_amount || "", notes: initial.notes || "", courier_id: initial.courier_id || "",
  }));
  const [method, setMethod] = useState<string>(initial.payment_method || "");
  const [changeFor, setChangeFor] = useState(initial.change_for || "");
  const [fee, setFee] = useState(initial.delivery_fee || "");
  const [useCashback, setUseCashback] = useState(false);
  const pct = data.establishment.cashback_percent;
  const totalNumber = parseMoney(f.total_amount) || 0;
  const cashbackToUse = useMemo(() => customer && useCashback ? Math.min(customer.cashback_balance, totalNumber) : 0, [customer, useCashback, totalNumber]);
  const charge = amountToCharge({ total_amount: f.total_amount ? totalNumber : null, cashback_used: cashbackToUse, delivery_fee: parseMoney(fee) || 0, payment_method: method });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(old => ({ ...old, [k]: e.target.value }));

  useEffect(() => {
    ref.current?.showModal();
    if (initial.pasted) applyText(initial.pasted);
    else if (initial.customer_phone) lookup(initial.customer_phone);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cliente conhecido: completa o nome e, se o endereço ainda não foi digitado, o endereço do último pedido (com o ponto no mapa).
  function applyKnown(c: Customer, overwriteName = false) {
    setF(old => ({ ...old, customer_name: overwriteName || !old.customer_name ? c.name || old.customer_name : old.customer_name }));
    if (c.last_destination && !typedDestination.current) {
      setF(old => ({ ...old, destination: old.destination || c.last_destination || "" }));
      if (c.last_latitude != null && c.last_longitude != null) setPoint({ address: c.last_destination, lat: c.last_latitude, lng: c.last_longitude });
    }
  }

  async function lookup(value: string) {
    const normalized = customerPhone(value);
    if (normalized === lastPhone.current) return;
    lastPhone.current = normalized;
    const version = ++lookupVersion.current;
    setCustomer(null); setUseCashback(false); setLookingUp(Boolean(normalized));
    if (!normalized) return;
    try {
      const r = await api<{ customer: Customer | null }>("/api/painel/customers?phone=" + encodeURIComponent(normalized));
      if (version !== lookupVersion.current) return;
      setCustomer(r.customer);
      if (r.customer) applyKnown(r.customer);
    } catch {
      if (version === lookupVersion.current) { setCustomer(null); lastPhone.current = null; }
    } finally { if (version === lookupVersion.current) setLookingUp(false); }
  }

  // Lê a mensagem colada e preenche o que encontrar. Roda a cada mudança no campo, então colar já basta.
  function applyText(value: string) {
    const p = parseOrderText(value, { ownNames: [data.establishment.name, data.user.name] });
    const got: string[] = [];
    if (p.phone) { setF(old => ({ ...old, customer_phone: phone(p.phone) })); lookup(p.phone); got.push("telefone"); }
    if (p.name) { setF(old => ({ ...old, customer_name: p.name! })); got.push("nome"); }
    if (p.destination) { setF(old => ({ ...old, destination: p.destination! })); setPoint(null); typedDestination.current = true; got.push("endereço"); }
    if (p.total != null) { setF(old => ({ ...old, total_amount: moneyText(p.total) })); got.push("valor"); }
    if (p.notes) { setF(old => ({ ...old, notes: p.notes! })); got.push(p.items.length ? "itens" : "observações"); }
    if (p.paymentMethod) { setMethod(p.paymentMethod); got.push("pagamento"); }
    if (p.changeFor != null) setChangeFor(moneyText(p.changeFor));
    if (p.deliveryFee != null) { setFee(moneyText(p.deliveryFee)); got.push("taxa"); }
    setFilled(got);
  }

  async function openPaste() {
    setPasting(true);
    try {
      const value = await readClipboardText();
      if (value.trim()) { setPasted(value); applyText(value); }
    } catch { /* sem permissão: a pessoa cola no campo */ }
  }

  function suggest(value: string, field: "phone" | "name") {
    const version = ++suggestVersion.current;
    const q = value.trim();
    if (q.length < 2 || (field === "phone" && q.replace(/\D/g, "").length < 3) || customerPhone(q)) { setSuggestions([]); return; }
    setTimeout(async () => {
      if (version !== suggestVersion.current) return;
      try {
        const r = await api<{ customers: Customer[] }>("/api/painel/customers?suggest=" + encodeURIComponent(q));
        if (version === suggestVersion.current) { setSuggestions(r.customers); setSuggestFor(field); }
      } catch { /* sugestões são opcionais */ }
    }, 220);
  }
  function pick(c: Customer) {
    suggestVersion.current++;
    setSuggestions([]);
    if (c.phone) { setF(old => ({ ...old, customer_phone: phone(c.phone) })); lookup(c.phone); }
    applyKnown(c, true);
  }
  const suggestionList = (field: "phone" | "name") => suggestFor === field && suggestions.length > 0 && <ul className="pt-suggest" role="listbox" aria-label="Clientes já atendidos">
    {suggestions.map(c => <li key={c.id}><button type="button" role="option" aria-selected="false" onMouseDown={ev => ev.preventDefault()} onClick={() => pick(c)}>
      <b>{c.name || phone(c.phone)}</b>
      <span>{phone(c.phone)}{c.last_destination ? " · " + c.last_destination : ""}</span>
    </button></li>)}
  </ul>;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const at = point && point.address === f.destination.trim() ? point : null;
      const r = await api<{ order: { id: string } }>("/api/painel/orders", { body: {
        ...form, menu_order_id: initial.menu_order_id, cashback_used: cashbackToUse, cashback_customer_id: cashbackToUse > 0 ? customer?.id : undefined,
        destination_latitude: at?.lat, destination_longitude: at?.lng,
      } });
      onCreated(r.order.id);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <form onSubmit={submit}>
      <div className="pt-between"><h2>{initial.menu_order_id ? "Aceitar pedido do cardápio" : "Novo pedido"}</h2><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
      {initial.menu_order_id ? <p className="pt-small pt-muted">Pedido enviado pelo cliente no cardápio digital. Confira, escolha o entregador e aceite.</p>
        : !pasting ? <button type="button" className="pt-paste-btn" onClick={openPaste}>
        <ClipboardPaste size={18} aria-hidden="true" /><span><b>Colar mensagem do WhatsApp</b><small>O Pitou preenche nome, telefone, endereço, valor e pagamento. Você só confere.</small></span>
      </button> : <div className="pt-paste-box">
        <label className="pt-field"><span>Cole aqui a mensagem do cliente</span>
          <textarea autoFocus={!initial.pasted} rows={5} value={pasted} onChange={e => { setPasted(e.target.value); applyText(e.target.value); }} placeholder={"Cole a conversa inteira ou só o pedido. Ex.:\nNome: Ana\nRua das Flores, 120\n2x X-Burger\nTotal R$ 52,90\nDinheiro, troco p/ 100"} /></label>
        <div className="pt-row"><button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setPasting(false)}>Fechar</button></div>
      </div>}
      {filled && (filled.length
        ? <p className="pt-success">Preenchido pela mensagem: {filled.join(", ")}. Confira antes de criar.</p>
        : <p className="pt-small pt-muted">Não encontrei dados de pedido nessa mensagem. Preencha os campos abaixo.</p>)}
      <label className="pt-field pt-suggest-wrap"><span>Telefone do cliente (WhatsApp)</span>
        <input name="customer_phone" inputMode="tel" autoComplete="off" placeholder="(44) 99999-0000" value={f.customer_phone}
          onBlur={ev => { lookup(ev.target.value); setTimeout(() => setSuggestions([]), 150); }}
          onChange={ev => { set("customer_phone")(ev); lookup(ev.target.value); suggest(ev.target.value, "phone"); }} />
        {suggestionList("phone")}
      </label>
      {customer && <p className="pt-small pt-muted">Cliente conhecido{customer.orders ? ` · ${customer.orders} pedido${customer.orders > 1 ? "s" : ""} entregue${customer.orders > 1 ? "s" : ""}` : ""}{customer.last_destination ? " · último endereço preenchido" : ""}.</p>}
      {customer && customer.cashback_balance > 0 && <label className="pt-check pt-notice">
        <input type="checkbox" checked={useCashback} onChange={ev => setUseCashback(ev.target.checked)} />
        <span>Cliente tem {brl(customer.cashback_balance)} de cashback. Usar neste pedido{cashbackToUse > 0 ? ` (${brl(cashbackToUse)})` : ""}?</span>
      </label>}
      <label className="pt-field pt-suggest-wrap"><span>Nome do cliente</span>
        <input name="customer_name" required minLength={2} maxLength={90} autoComplete="off" value={f.customer_name}
          onBlur={() => setTimeout(() => setSuggestions([]), 150)}
          onChange={ev => { set("customer_name")(ev); if (!customer) suggest(ev.target.value, "name"); }} />
        {suggestionList("name")}
      </label>
      <label className="pt-field"><span>Endereço de entrega</span><input name="destination" required minLength={5} maxLength={240} placeholder="Rua, número, bairro, cidade" value={f.destination} onChange={ev => { typedDestination.current = true; set("destination")(ev); }} /></label>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Valor do pedido (R$)</span><input name="total_amount" inputMode="decimal" placeholder="0,00" value={f.total_amount} onChange={set("total_amount")} /></label>
        <label className="pt-field"><span>Entregador</span>
          <CourierSelect value={f.courier_id} couriers={data.couriers} onChange={id => setF(old => ({ ...old, courier_id: id }))} label="Escolher depois" />
          <input type="hidden" name="courier_id" value={f.courier_id} />
        </label>
      </div>
      <PaymentFields method={method} setMethod={setMethod} changeFor={changeFor} setChangeFor={setChangeFor} fee={fee} setFee={setFee} />
      <label className="pt-field"><span>Observações</span><textarea name="notes" maxLength={300} placeholder="Itens, troco, ponto de referência, interfone…" value={f.notes} onChange={set("notes")} /></label>
      {charge != null && charge > 0 && <p className="pt-notice"><b>Cobrar na entrega: {brl(charge)}</b>{method ? ` · ${paymentText({ payment_method: method, change_for: parseMoney(changeFor), total_amount: totalNumber, cashback_used: cashbackToUse, delivery_fee: parseMoney(fee) })}` : ""}</p>}
      {pct > 0 && <p className="pt-small pt-muted">Com telefone e valor, o cliente ganha {pct.toLocaleString("pt-BR")}% de cashback quando a entrega for concluída.</p>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block" disabled={busy || lookingUp}>{busy ? "Criando…" : lookingUp ? "Consultando cliente…" : initial.menu_order_id ? "Aceitar e criar pedido" : "Criar pedido"}</button>
    </form>
  </dialog>;
}

function CreatedDialog({ order, establishmentName, onClose }: { order: Order | null; establishmentName: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  if (!order) return null;
  const url = trackingUrl(order);
  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <div className="pt-dialog-body">
      <h2>Pedido {order.number ? "#" + order.number : ""} criado</h2>
      <p className="pt-muted">Envie o link para o cliente acompanhar a entrega.</p>
      <input className="pt-input" readOnly value={url} onFocus={ev => ev.currentTarget.select()} aria-label="Link do cliente" />
      <div className="pt-row">
        {order.customer_phone && <a className="pt-btn pt-btn-blue" target="_blank" rel="noreferrer" href={whatsappUrl(order.customer_phone, `Olá, ${order.customer_name}! Acompanhe seu pedido de ${establishmentName} em tempo real: ${url}`)}><MessageCircle size={17} /> Enviar pelo WhatsApp</a>}
        {order.courier_phone && <a className="pt-btn pt-btn-light" target="_blank" rel="noreferrer" href={whatsappUrl(order.courier_phone, summary(order))}><MessageCircle size={17} /> Mandar para o entregador</a>}
        <button className="pt-btn pt-btn-light" onClick={() => navigator.clipboard?.writeText(url).catch(() => {})}><Copy size={16} /> Copiar link</button>
        <button className="pt-btn" onClick={onClose}>Pronto</button>
      </div>
    </div>
  </dialog>;
}
