"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Bike, Check, ChevronDown, Copy, HandCoins, Map as MapIcon, MessageCircle, Phone, Plus, Smartphone } from "lucide-react";
import FleetMap, { type FleetCourier } from "../components/FleetMap";
import { ago, api, ApiError, brl, dateTime, phone, statusLabel, toPoint, vehicleLabel, whatsappUrl } from "../components/client";
import type { Courier, Overview } from "./types";
import { useInApp } from "../components/nativeApp";

type Stats = {
  id: string; today_delivered: number; today_avg_minutes: number | null; today_revenue: number;
  week_delivered: number; week_cancelled: number; week_avg_minutes: number | null; week_on_time: number; week_verified: number;
  unpaid_deliveries: number; unpaid_amount: number; unpaid_since: string | null; last_payout_at: string | null;
};
type Current = { id: string; number: number | null; customer_name: string; destination: string; status: string; created_at: string; courier_id: string };
type State = "route" | "waiting" | "free" | "offline" | "off";
const stateInfo: Record<State, { label: string; cls: string }> = {
  route: { label: "Em entrega", cls: "route" }, waiting: { label: "Pedido aguardando saída", cls: "waiting" }, free: { label: "Disponível", cls: "free" }, offline: { label: "Sem sinal", cls: "offline" }, off: { label: "Desativado", cls: "off" },
};
const ONLINE_MS = 10 * 60000;
const pct = (a: number, b: number) => b ? Math.round(a / b * 100) + "%" : "–";

function courierState(c: Courier, now: number): State {
  if (!c.active) return "off";
  if (c.route_orders > 0) return "route";
  if (c.active_orders > 0) return "waiting";
  return c.last_seen && now - new Date(c.last_seen).getTime() < ONLINE_MS ? "free" : "offline";
}

export default function CouriersTab({ data, refresh }: { data: Overview; refresh: () => Promise<void> }) {
  const inApp = useInApp();
  const { couriers, plan, establishment } = data;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsSlot, setNeedsSlot] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [link, setLink] = useState<{ name: string; phone: string | null; url: string } | null>(null);
  const [stats, setStats] = useState<Record<string, Stats>>({});
  const [current, setCurrent] = useState<Current[]>([]);
  const [loadedAt, setLoadedAt] = useState(() => new Date().toISOString());
  const now = Date.now();
  const full = plan.activeCouriers >= plan.courierLimit;

  const loadStats = useCallback(async () => {
    try {
      const r = await api<{ stats: Stats[]; current: Current[] }>("/api/painel/couriers");
      setStats(Object.fromEntries(r.stats.map(s => [s.id, s]))); setCurrent(r.current); setLoadedAt(new Date().toISOString());
    } catch { /* os cartões continuam com os dados básicos */ }
  }, []);
  // Recarrega quando o painel atualiza (a cada poucos segundos) ou algo muda nos entregadores.
  const signature = couriers.map(c => `${c.id}:${c.active_orders}:${c.active}:${c.fee_per_delivery}`).join() + data.today.delivered;
  useEffect(() => { loadStats(); }, [signature, loadStats]);

  const states = useMemo(() => couriers.map(c => courierState(c, now)), [couriers, now]);
  const count = (s: State) => states.filter(x => x === s).length;
  const totalDue = Object.values(stats).reduce((sum, s) => sum + s.unpaid_amount, 0);
  const sorted = [...couriers].sort((a, b) => {
    const order: State[] = ["route", "waiting", "free", "offline", "off"];
    return order.indexOf(courierState(a, now)) - order.indexOf(courierState(b, now)) || (stats[b.id]?.today_delivered || 0) - (stats[a.id]?.today_delivered || 0);
  });
  const fleet = useMemo<FleetCourier[]>(() => couriers.flatMap(c => {
    const p = toPoint(c.last_latitude, c.last_longitude);
    const s = courierState(c, now);
    if (!p || s === "off") return [];
    return [{ id: c.id, name: c.name, point: p, state: s === "route" || s === "waiting" ? "route" : s === "free" ? "free" : "stale", detail: `${stateInfo[s].label} · visto ${ago(c.last_seen, now)}` }];
  }), [couriers, now]);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    setBusy(true); setError(""); setNeedsSlot(false);
    try {
      const r = await api<{ courier: { name: string }; courier_url: string }>("/api/painel/couriers", { body });
      setLink({ name: r.courier.name, phone: String(body.phone || "") || null, url: r.courier_url });
      form.reset(); setAdding(false);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError && err.code === "courier_limit") setNeedsSlot(true);
    } finally { setBusy(false); }
  }

  async function addSlot() {
    setBusy(true); setError("");
    try {
      await api("/api/painel/settings", { method: "PATCH", body: { extra_couriers: plan.extraCouriers + 1 } });
      setNeedsSlot(false);
      await refresh();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return <>
    {inApp ? <div className="pt-stats">
      <div className="pt-stat"><b>{count("route")}</b><span>Em entrega</span></div>
      <div className="pt-stat"><b>{count("free")}</b><span>Disponíveis</span></div>
      <div className="pt-stat"><b>{brl(totalDue)}</b><span>A pagar</span></div>
    </div> : <div className="pt-stats">
      <div className="pt-stat"><b>{count("route")}</b><span>Em entrega agora{count("waiting") ? ` · ${count("waiting")} aguardando saída` : ""}</span></div>
      <div className="pt-stat"><b>{count("free")}</b><span>Disponíveis (sinal nos últimos 10 min)</span></div>
      <div className="pt-stat"><b>{count("offline")}</b><span>Sem sinal</span></div>
      <div className="pt-stat"><b>{Object.values(stats).reduce((s, x) => s + x.today_delivered, 0)}</b><span>Entregas da equipe hoje</span></div>
      <div className="pt-stat"><b>{brl(totalDue)}</b><span>A pagar aos entregadores</span></div>
    </div>}
    <div className="pt-card pt-stack">
      <div className="pt-between">
        <div>
          <h2>Entregadores</h2>
          <p className="pt-muted" style={{ marginTop: 4 }}>
            {plan.activeCouriers} de {plan.courierLimit} vagas em uso ({plan.includedCouriers} incluídas no plano{plan.extraCouriers ? ` + ${plan.extraCouriers} adicional${plan.extraCouriers > 1 ? "is" : ""}` : ""}).
          </p>
        </div>
        <div className="pt-row">
          <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setShowMap(v => !v)} aria-expanded={showMap}><MapIcon size={16} aria-hidden="true" /> {showMap ? "Esconder mapa" : "Ver equipe no mapa"}</button>
          <button className="pt-btn pt-btn-sm" onClick={() => setAdding(v => !v)} aria-expanded={adding}><Plus size={16} aria-hidden="true" /> Cadastrar entregador</button>
        </div>
      </div>
      {adding && <form className="pt-form-grid" onSubmit={create} style={{ alignItems: "end" }}>
        <label className="pt-field"><span>Nome</span><input name="name" required minLength={2} maxLength={80} autoFocus /></label>
        <label className="pt-field"><span>Telefone (WhatsApp)</span><input name="phone" inputMode="tel" placeholder="(44) 99999-0000" /></label>
        <label className="pt-field"><span>Veículo</span><select name="vehicle_type" defaultValue="moto">{Object.entries(vehicleLabel).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
        <label className="pt-field"><span>Valor por entrega (R$)</span><input name="fee_per_delivery" inputMode="decimal" placeholder="0,00" /></label>
        <button className="pt-btn" disabled={busy}><Plus size={17} aria-hidden="true" /> Cadastrar</button>
      </form>}
      {full && !needsSlot && <p className="pt-notice">Todas as vagas estão em uso. Cada entregador adicional custa {brl(plan.extraCourierPrice)}/mês.</p>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      {(needsSlot || full) && <div className="pt-notice pt-between">
        <span>Adicionar 1 vaga de entregador: +{brl(plan.extraCourierPrice)}/mês. Sua mensalidade passa a ser {brl(plan.monthly + plan.extraCourierPrice)}.</span>
        <button className="pt-btn pt-btn-sm" disabled={busy} onClick={addSlot}>Adicionar vaga</button>
      </div>}
      {showMap && <FleetMap couriers={fleet} store={toPoint(establishment.latitude, establishment.longitude)} logo={establishment.logo_url} height={380}
        emptyText="Os entregadores aparecem aqui depois que compartilham o GPS pelo link deles." />}
    </div>
    {link && <LinkCard name={link.name} phoneNumber={link.phone} url={link.url} establishment={establishment.name} onClose={() => setLink(null)} />}
    {couriers.length === 0 ? <div className="pt-card pt-empty"><Bike size={28} aria-hidden="true" /><b>Nenhum entregador cadastrado ainda</b><span>Cadastre o primeiro: ele recebe um link e usa pelo celular, sem instalar nada.</span></div> :
      <div className="pt-courier-grid">{sorted.map(c => <CourierCard key={c.id} courier={c} state={courierState(c, now)} stats={stats[c.id]} current={current.filter(o => o.courier_id === c.id)}
        loadedAt={loadedAt} now={now} establishment={establishment.name}
        refresh={async () => { await refresh(); await loadStats(); }} onLink={url => setLink({ name: c.name, phone: c.phone, url })} />)}</div>}
  </>;
}

function LinkCard({ name, phoneNumber, url, establishment, onClose }: { name: string; phoneNumber: string | null; url: string; establishment: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return <div className="pt-card pt-stack" style={{ border: "2px solid var(--lime)" }}>
    <h3>Link do entregador {name}</h3>
    <p className="pt-muted pt-small">Envie este link só para o entregador. Ele abre no celular, sem instalar nada. Por segurança, o link aparece apenas agora; se perder, gere outro.</p>
    <div className="pt-copy">
      <input className="pt-input" readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label="Link do entregador" />
      <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {})}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar"}</button>
    </div>
    <div className="pt-row">
      {phoneNumber && <a className="pt-btn pt-btn-blue" target="_blank" rel="noreferrer" href={whatsappUrl(phoneNumber, `Olá, ${name}! Este é o seu link de entregas do ${establishment} no Pitou: ${url}`)}><MessageCircle size={17} /> Enviar pelo WhatsApp</a>}
      <button className="pt-btn pt-btn-light" onClick={onClose}>Fechar</button>
    </div>
  </div>;
}

type Detail = {
  payouts: { id: string; amount: number; deliveries: number; created_at: string }[];
  recent: { id: string; number: number | null; customer_name: string; destination: string; status: string; created_at: string; courier_fee: number | null; paid: boolean; minutes: number | null }[];
};

function CourierCard({ courier: c, state, stats: s, current, loadedAt, now, establishment, refresh, onLink }: {
  courier: Courier; state: State; stats?: Stats; current: Current[]; loadedAt: string; now: number; establishment: string;
  refresh: () => Promise<void>; onLink: (url: string) => void;
}) {
  const inApp = useInApp();
  const [moreOpts, setMoreOpts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirmSettle, setConfirmSettle] = useState(false);
  const [paid, setPaid] = useState("");
  const [appCode, setAppCode] = useState("");
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const info = stateInfo[state];

  async function act(body: Record<string, unknown>) {
    setBusy(true); setError(""); setPaid("");
    try {
      const r = await api<{ courier_url?: string; code?: string; payout?: { amount: number; deliveries: number } }>(`/api/painel/couriers/${c.id}`, { method: "PATCH", body });
      if (r.courier_url) onLink(r.courier_url);
      if (r.code) setAppCode(r.code);
      if (r.payout) setPaid(`Acerto registrado: ${brl(r.payout.amount)} por ${r.payout.deliveries} entrega${r.payout.deliveries > 1 ? "s" : ""}.`);
      setEditing(false); setConfirmSettle(false);
      await refresh();
      if (open) loadDetail();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function loadDetail() {
    try { setDetail(await api<Detail>(`/api/painel/couriers/${c.id}`)); } catch (err) { setError((err as Error).message); }
  }
  function toggle() { const next = !open; setOpen(next); if (next) loadDetail(); }

  return <article className={"pt-card pt-courier-card" + (c.active ? "" : " is-off")}>
    {editing ? <form className="pt-form-grid" style={{ alignItems: "end" }} onSubmit={e => { e.preventDefault(); act({ action: "edit", ...Object.fromEntries(new FormData(e.currentTarget)) }); }}>
      <label className="pt-field"><span>Nome</span><input name="name" defaultValue={c.name} required minLength={2} /></label>
      <label className="pt-field"><span>Telefone</span><input name="phone" defaultValue={c.phone || ""} inputMode="tel" /></label>
      <label className="pt-field"><span>Veículo</span><select name="vehicle_type" defaultValue={c.vehicle_type || "moto"}>{Object.entries(vehicleLabel).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
      <label className="pt-field"><span>Valor por entrega (R$)</span><input name="fee_per_delivery" inputMode="decimal" defaultValue={c.fee_per_delivery ? String(c.fee_per_delivery).replace(".", ",") : ""} placeholder="0,00" /></label>
      <div className="pt-row"><button className="pt-btn" disabled={busy}>Salvar</button><button type="button" className="pt-btn pt-btn-light" onClick={() => setEditing(false)}>Cancelar</button></div>
    </form> : <>
      <header className="pt-courier-head">
        <span className={"pt-avatar " + info.cls} aria-hidden="true">{c.name.trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join("")}</span>
        <div className="pt-grow">
          <div className="pt-row" style={{ gap: 8 }}><h3>{c.name}</h3><span className={"pt-state " + info.cls}><i />{info.label}</span></div>
          <p className="pt-small pt-muted" style={{ marginTop: 3 }}>
            {inApp ? <>{vehicleLabel[c.vehicle_type] || "Moto"}{c.active ? (c.last_seen ? ` · GPS ${ago(c.last_seen, now)}` : " · ainda não entrou") : " · sem acesso"}</> : <>
            {vehicleLabel[c.vehicle_type] || "Moto"}{c.phone ? " · " + phone(c.phone) : ""} · {c.active ? (c.has_link ? "link ativo" : "sem link ativo") : "sem acesso"}
            {c.active && ` · sinal ${ago(c.last_seen, now)}`}</>}
          </p>
        </div>
        {c.phone && <div className="pt-row" style={{ gap: 6 }}>
          <a className="pt-icon-ghost" href={"tel:" + c.phone} aria-label={"Ligar para " + c.name}><Phone size={16} /></a>
          <a className="pt-icon-ghost" href={whatsappUrl(c.phone, `Oi, ${c.name.split(" ")[0]}! Aqui é do ${establishment}.`)} target="_blank" rel="noreferrer" aria-label={"WhatsApp de " + c.name}><MessageCircle size={16} /></a>
        </div>}
      </header>

      {current.length > 0 && <ul className="pt-courier-now">
        {current.map(o => <li key={o.id}><span className={"pt-badge " + o.status}>{statusLabel[o.status]}</span> <b>#{o.number ?? "–"}</b> {o.customer_name}<small className="pt-muted"> · {o.destination}</small></li>)}
      </ul>}

      {inApp ? <p className="pt-courier-line">
        <b>{s?.today_delivered ?? 0}</b> hoje · <b>{s?.week_delivered ?? 0}</b> em 7 dias{s && s.week_delivered ? <> · <b>{pct(s.week_on_time, s.week_delivered)}</b> no prazo</> : null}
      </p> : <div className="pt-metrics">
        <div><span>Hoje</span><b>{s?.today_delivered ?? "–"}</b><small>entrega{s?.today_delivered === 1 ? "" : "s"}{s?.today_avg_minutes != null ? ` · ${s.today_avg_minutes} min` : ""}</small></div>
        <div><span>7 dias</span><b>{s?.week_delivered ?? "–"}</b><small>{s?.week_avg_minutes != null ? `${s.week_avg_minutes} min médio` : "entregas"}</small></div>
        <div><span>No prazo</span><b>{s ? pct(s.week_on_time, s.week_delivered) : "–"}</b><small>últimos 7 dias</small></div>
        <div><span>Com código</span><b>{s ? pct(s.week_verified, s.week_delivered) : "–"}</b><small>{s?.week_cancelled ? `${s.week_cancelled} cancelada${s.week_cancelled > 1 ? "s" : ""}` : "sem cancelamentos"}</small></div>
      </div>}

      <div className="pt-payout">
        <HandCoins size={20} aria-hidden="true" />
        <div className="pt-grow">
          <b>{s ? brl(s.unpaid_amount) : "–"} a pagar</b>
          <small className="pt-muted">{c.fee_per_delivery ? `${brl(c.fee_per_delivery)} por entrega` : "Defina o valor por entrega em Editar"}{!inApp && s?.unpaid_deliveries ? ` · ${s.unpaid_deliveries} entrega${s.unpaid_deliveries > 1 ? "s" : ""} desde ${dateTime(s.unpaid_since)}` : ""}{s?.last_payout_at ? ` · último acerto ${ago(s.last_payout_at, now)}` : ""}</small>
        </div>
        {s && s.unpaid_deliveries > 0 && (!confirmSettle
          ? <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => setConfirmSettle(true)}>Acertar</button>
          : <span className="pt-row" style={{ gap: 6 }}>
            <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => act({ action: "settle", until: loadedAt })}>Confirmar {brl(s.unpaid_amount)} pago</button>
            <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setConfirmSettle(false)}>Voltar</button>
          </span>)}
      </div>
      {paid && <p className="pt-success">{paid}</p>}
      {appCode && <div className="pt-notice pt-app-code">
        <div className="pt-grow">
          <span className="pt-small">Código de acesso de {c.name.split(" ")[0]} no app Pitou (vale 24 h, uma vez):</span>
          <b className="pt-app-code-num">{appCode.slice(0, 3)} {appCode.slice(3)}</b>
          <span className="pt-small pt-muted">No app, ele toca em <b>Sou entregador</b> e entra com o telefone {c.phone ? phone(c.phone) : ""} e este código.</span>
        </div>
        {c.phone && <a className="pt-btn pt-btn-sm" href={whatsappUrl(c.phone, `Oi, ${c.name.split(" ")[0]}! Para entrar no app Pitou: toque em "Sou entregador" e use seu telefone e o código ${appCode} (vale 24 horas).`)} target="_blank" rel="noreferrer"><MessageCircle size={15} aria-hidden="true" /> Enviar no WhatsApp</a>}
      </div>}

      {inApp ? <div className="pt-row" style={{ gap: 6 }}>
        {c.active ? <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => act({ action: "app_code" })}><Smartphone size={15} aria-hidden="true" /> Código para o app</button>
          : <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => act({ action: "activate" })}>Reativar</button>}
        <button className="pt-btn pt-btn-light pt-btn-sm" aria-expanded={moreOpts} onClick={() => setMoreOpts(v => !v)}>{moreOpts ? "Menos" : "Mais opções"}</button>
        {moreOpts && <>
          {c.active && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "new_link" })}>{c.has_link ? "Gerar novo link" : "Gerar link"}</button>}
          {c.active && c.has_link && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "revoke_link" })}>Bloquear link</button>}
          <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => setEditing(true)}>Editar</button>
          <button className="pt-btn pt-btn-light pt-btn-sm" onClick={toggle} aria-expanded={open}>Entregas e acertos</button>
          {c.active && <button className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={() => act({ action: "deactivate" })}>Desativar</button>}
        </>}
      </div> :
      <div className="pt-row" style={{ gap: 6 }}>
        {c.active && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "new_link" })}>{c.has_link ? "Gerar novo link" : "Gerar link"}</button>}
        {c.active && c.has_link && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "revoke_link" })}>Bloquear link</button>}
        {c.active && <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => act({ action: "app_code" })}><Smartphone size={15} aria-hidden="true" /> Código para o app</button>}
        <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => setEditing(true)}>Editar</button>
        {c.active ? <button className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={() => act({ action: "deactivate" })}>Desativar</button>
          : <button className="pt-btn pt-btn-sm" disabled={busy} onClick={() => act({ action: "activate" })}>Reativar</button>}
        <button className="pt-btn pt-btn-light pt-btn-sm pt-push" onClick={toggle} aria-expanded={open}>Entregas e acertos <ChevronDown size={15} style={{ transform: open ? "rotate(180deg)" : undefined }} /></button>
      </div>}
      {open && <div className="pt-courier-detail">
        {!detail ? <p className="pt-small pt-muted">Carregando…</p> : <>
          <div>
            <p className="pt-small pt-muted">Últimas entregas</p>
            {detail.recent.length === 0 ? <p className="pt-small">Nenhuma entrega finalizada ainda.</p> : <ul className="pt-plain-list pt-small">
              {detail.recent.map(o => <li key={o.id} className="pt-between">
                <span><b>#{o.number ?? "–"}</b> {o.customer_name} <span className="pt-muted">· {dateTime(o.created_at)}{o.minutes != null ? ` · ${o.minutes} min` : ""}</span></span>
                <span>{o.status === "cancelled" ? <span className="pt-badge cancelled">Cancelado</span> : o.courier_fee != null ? <>{brl(o.courier_fee)} <span className="pt-muted">{o.paid ? "pago" : "a pagar"}</span></> : "–"}</span>
              </li>)}
            </ul>}
          </div>
          <div>
            <p className="pt-small pt-muted">Acertos</p>
            {detail.payouts.length === 0 ? <p className="pt-small">Nenhum acerto registrado.</p> : <ul className="pt-plain-list pt-small">
              {detail.payouts.map(p => <li key={p.id} className="pt-between"><span>{dateTime(p.created_at)} · {p.deliveries} entrega{p.deliveries > 1 ? "s" : ""}</span><b>{brl(p.amount)}</b></li>)}
            </ul>}
          </div>
        </>}
      </div>}
    </>}
    {error && <p className="pt-error" role="alert">{error}</p>}
  </article>;
}
