"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, Download, SlidersHorizontal } from "lucide-react";
import { useInApp } from "../components/nativeApp";
import { api, actorLabel, brl, dateTime, paymentLabel, phone, statusLabel, time } from "../components/client";
import type { Courier } from "./types";

type Row = {
  id: string; number: number | null; customer_name: string; customer_phone: string | null; destination: string; status: string;
  created_at: string; delivered_at: string | null; cancelled_at: string | null; courier_name: string | null; total_amount: number | null;
  cashback_used: number; cashback_earned: number; minutes: number | null; code_verified?: boolean;
  payment_method: string | null; delivery_fee: number | null; courier_fee: number | null; notes: string | null;
};
type Totals = {
  total: number; delivered: number; cancelled: number; revenue: number; cashback: number; avg_minutes: number | null;
  delivery_fees: number; courier_fees: number; with_value: number; on_time: number;
};
type Day = { day: string; delivered: number; cancelled: number; revenue: number };
type ByCourier = { id: string | null; name: string; delivered: number; cancelled: number; avg_minutes: number | null; on_time: number; revenue: number; courier_fees: number };
type Hour = { hour: number; orders: number };

const isoDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86400000));
const presets = [
  { id: "hoje", label: "Hoje", range: () => [daysAgo(0), daysAgo(0)] },
  { id: "ontem", label: "Ontem", range: () => [daysAgo(1), daysAgo(1)] },
  { id: "7", label: "7 dias", range: () => [daysAgo(6), daysAgo(0)] },
  { id: "30", label: "30 dias", range: () => [daysAgo(29), daysAgo(0)] },
  { id: "mes", label: "Este mês", range: () => { const d = new Date(); return [isoDay(new Date(d.getFullYear(), d.getMonth(), 1)), daysAgo(0)]; } },
] as const;
const weekday = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
const shortDay = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const pct = (a: number, b: number) => b ? Math.round(a / b * 100) + "%" : "–";

export default function HistoryTab({ couriers }: { couriers: Courier[] }) {
  const [filters, setFilters] = useState(() => ({ from: daysAgo(6), to: daysAgo(0), status: "", courier: "", payment: "", q: "" }));
  const [rows, setRows] = useState<Row[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [days, setDays] = useState<Day[]>([]);
  const [byCourier, setByCourier] = useState<ByCourier[]>([]);
  const [hours, setHours] = useState<Hour[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const query = useCallback(() => new URLSearchParams(Object.entries(filters).filter(([, v]) => v)), [filters]);

  const load = useCallback(async (nextPage: number) => {
    setLoading(true); setError("");
    const params = query();
    params.set("page", String(nextPage));
    try {
      const r = await api<{ orders: Row[]; totals: Totals; days: Day[]; byCourier: ByCourier[]; hours: Hour[]; hasMore: boolean }>("/api/painel/history?" + params);
      setRows(prev => nextPage === 0 ? r.orders : [...prev, ...r.orders]);
      setTotals(r.totals); setHasMore(r.hasMore); setPage(nextPage);
      if (nextPage === 0) { setDays(r.days); setByCourier(r.byCourier); setHours(r.hours); }
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  }, [query]);

  useEffect(() => { const t = setTimeout(() => load(0), 250); return () => clearTimeout(t); }, [load]);
  const set = (k: keyof typeof filters) => (e: { target: { value: string } }) => setFilters(f => ({ ...f, [k]: e.target.value }));
  const activePreset = presets.find(p => { const [a, b] = p.range(); return a === filters.from && b === filters.to; })?.id;
  const app = useInApp();
  const [showFilters, setShowFilters] = useState(false);
  const extraFilters = [filters.status, filters.courier, filters.payment].filter(Boolean).length + (activePreset ? 0 : 1);
  const ticket = totals && totals.with_value ? totals.revenue / totals.with_value : 0;

  return <>
    <div className="pt-card pt-stack">
      <div className="pt-between">
        <h2>Histórico de entregas</h2>
        <a className="pt-btn pt-btn-light pt-btn-sm" href={"/api/painel/history?" + query() + "&format=csv"} download><Download size={16} aria-hidden="true" /> Baixar planilha</a>
      </div>
      <div className="pt-chips" role="group" aria-label="Período">
        {presets.map(p => <button key={p.id} className="pt-chip" aria-pressed={activePreset === p.id} onClick={() => { const [from, to] = p.range(); setFilters(f => ({ ...f, from, to })); }}>{p.label}</button>)}
      </div>
      {app && <div className="pt-history-appbar">
        <input className="pt-input" type="search" aria-label="Buscar" placeholder="Buscar cliente, telefone ou nº" value={filters.q} onChange={set("q")} />
        <button className="pt-btn pt-btn-light pt-btn-sm" aria-expanded={showFilters} onClick={() => setShowFilters(v => !v)}>
          <SlidersHorizontal size={16} aria-hidden="true" /> Filtros{extraFilters ? ` (${extraFilters})` : ""}
        </button>
      </div>}
      {(!app || showFilters) && <div className="pt-form-grid">
        <label className="pt-field"><span>De</span><input type="date" value={filters.from} onChange={set("from")} /></label>
        <label className="pt-field"><span>Até</span><input type="date" value={filters.to} onChange={set("to")} /></label>
        <label className="pt-field"><span>Situação</span>
          <select value={filters.status} onChange={set("status")}><option value="">Todas</option><option value="delivered">Entregues</option><option value="cancelled">Canceladas</option></select></label>
        <label className="pt-field"><span>Entregador</span>
          <select value={filters.courier} onChange={set("courier")}><option value="">Todos</option><option value="none">Sem entregador</option>{couriers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="pt-field"><span>Pagamento</span>
          <select value={filters.payment} onChange={set("payment")}><option value="">Todos</option>{Object.entries(paymentLabel).map(([id, l]) => <option key={id} value={id}>{l}</option>)}<option value="none">Não informado</option></select></label>
        {!app && <label className="pt-field"><span>Buscar</span><input type="search" placeholder="Cliente, telefone, endereço ou nº" value={filters.q} onChange={set("q")} /></label>}
      </div>}
    </div>
    {totals && <div className="pt-stats">
      <div className="pt-stat"><b>{totals.delivered}</b><span>Entregues{totals.cancelled ? ` · ${totals.cancelled} cancelada${totals.cancelled > 1 ? "s" : ""}` : ""}</span></div>
      <div className="pt-stat"><b>{brl(totals.revenue)}</b><span>Vendido{totals.delivery_fees ? ` + ${brl(totals.delivery_fees)} de entrega` : ""}</span></div>
      <div className="pt-stat"><b>{ticket ? brl(ticket) : "–"}</b><span>Ticket médio</span></div>
      <div className="pt-stat"><b>{totals.avg_minutes != null ? totals.avg_minutes + " min" : "–"}</b><span>Tempo médio · {pct(totals.on_time, totals.delivered)} no prazo</span></div>
      <div className="pt-stat"><b>{brl(totals.courier_fees)}</b><span>Repasse aos entregadores</span></div>
      <div className="pt-stat"><b>{brl(totals.cashback)}</b><span>Cashback gerado</span></div>
    </div>}
    {totals && totals.total > 0 && <div className="pt-history-grid">
      <DaysChart days={fillDays(days, filters.from, filters.to)} />
      <HoursChart hours={hours} />
    </div>}
    {byCourier.length > 0 && totals && totals.total > 0 && <div className="pt-card pt-stack">
      <h3>Por entregador</h3>
      <div className="pt-table-wrap pt-table-flat"><table className="pt-table">
        <thead><tr><th>Entregador</th><th className="pt-num">Entregas</th><th className="pt-num">Canceladas</th><th className="pt-num">Tempo médio</th><th className="pt-num">No prazo</th><th className="pt-num">Vendido</th><th className="pt-num">Repasse</th></tr></thead>
        <tbody>{byCourier.map(c => <tr key={c.id || "none"}>
          <td>{c.name}</td><td className="pt-num">{c.delivered}</td><td className="pt-num">{c.cancelled || "–"}</td>
          <td className="pt-num">{c.avg_minutes != null ? c.avg_minutes + " min" : "–"}</td><td className="pt-num">{pct(c.on_time, c.delivered)}</td>
          <td className="pt-num">{brl(c.revenue)}</td><td className="pt-num">{c.courier_fees ? brl(c.courier_fees) : "–"}</td>
        </tr>)}</tbody>
      </table></div>
    </div>}
    {error && <p className="pt-error" role="alert">{error}</p>}
    {rows.length === 0 && !loading ? <div className="pt-card pt-empty">Nenhuma entrega finalizada neste período.</div> :
      <div className="pt-table-wrap"><table className="pt-table pt-table-cards pt-table-click">
        <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Endereço</th><th>Entregador</th><th>Situação</th><th className="pt-num">Tempo</th><th className="pt-num">Valor</th><th>Pagamento</th><th className="pt-num">Cashback</th><th aria-label="Detalhes" /></tr></thead>
        <tbody>{rows.map(r => <Fragment key={r.id}>
          <tr onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
            <td data-label="Nº">{r.number ?? "–"}</td>
            <td data-label="Data">{dateTime(r.created_at)}</td>
            <td data-label="Cliente">{r.customer_name}{r.customer_phone && <div className="pt-small pt-muted">{phone(r.customer_phone)}</div>}</td>
            <td data-label="Endereço" className="wrap">{r.destination}</td>
            <td data-label="Entregador">{r.courier_name || "–"}</td>
            <td data-label="Situação"><span className={"pt-badge " + r.status}>{statusLabel[r.status]}</span>{r.status === "delivered" && r.code_verified && <span className="pt-verified" title="Código de entrega confirmado"> Verificada</span>}</td>
            <td data-label="Tempo" className="pt-num">{r.minutes != null ? r.minutes + " min" : "–"}</td>
            <td data-label="Valor" className="pt-num">{r.total_amount != null ? brl(r.total_amount) : "–"}{r.delivery_fee ? <div className="pt-small pt-muted">+ {brl(r.delivery_fee)} entrega</div> : null}</td>
            <td data-label="Pagamento">{r.payment_method ? paymentLabel[r.payment_method] : "–"}</td>
            <td data-label="Cashback" className="pt-num">{r.cashback_earned > 0 ? "+" + brl(r.cashback_earned) : r.cashback_used > 0 ? "−" + brl(r.cashback_used) : "–"}</td>
            <td className="pt-row-toggle"><button className="pt-icon-ghost" aria-label={open === r.id ? "Fechar detalhes" : "Ver detalhes"} onClick={e => { e.stopPropagation(); setOpen(open === r.id ? null : r.id); }}><ChevronDown size={16} style={{ transform: open === r.id ? "rotate(180deg)" : undefined }} /></button></td>
          </tr>
          {open === r.id && <tr className="pt-row-detail"><td colSpan={11}><RowDetail row={r} /></td></tr>}
        </Fragment>)}</tbody>
      </table></div>}
    {hasMore && <button className="pt-btn pt-btn-light" disabled={loading} onClick={() => load(page + 1)}>{loading ? "Carregando…" : "Carregar mais"}</button>}
  </>;
}

function RowDetail({ row }: { row: Row }) {
  const [updates, setUpdates] = useState<{ status: string; actor_type: string; created_at: string }[] | null>(null);
  useEffect(() => { api<{ updates: NonNullable<typeof updates> }>(`/api/painel/orders/${row.id}`).then(r => setUpdates(r.updates)).catch(() => setUpdates([])); }, [row.id]);
  return <div className="pt-row-detail-body">
    <dl className="pt-kv">
      {row.notes && <><dt>Observações</dt><dd>{row.notes}</dd></>}
      {row.delivery_fee != null && <><dt>Taxa de entrega</dt><dd>{brl(row.delivery_fee)}</dd></>}
      {row.courier_fee != null && <><dt>Repasse</dt><dd>{brl(row.courier_fee)} para {row.courier_name || "o entregador"}</dd></>}
      <dt>{row.status === "cancelled" ? "Cancelado" : "Entregue"}</dt><dd>{dateTime(row.delivered_at || row.cancelled_at)}</dd>
    </dl>
    <div>
      <p className="pt-small pt-muted" style={{ marginBottom: 6 }}>Linha do tempo</p>
      {updates === null ? <p className="pt-small pt-muted">Carregando…</p> : <ol className="pt-timeline">
        {updates.map((u, i) => <li key={i}><time>{time(u.created_at)}</time><span>{statusLabel[u.status] || u.status} <span className="pt-muted">· {actorLabel[u.actor_type] || u.actor_type}</span></span></li>)}
      </ol>}
    </div>
  </div>;
}

/** Completa os dias sem pedido com zero, para o gráfico não esconder os buracos. */
function fillDays(days: Day[], from: string, to: string): Day[] {
  const first = from || days[0]?.day, last = to || days[days.length - 1]?.day;
  if (!first || !last) return days;
  const byDay = new Map(days.map(d => [d.day, d]));
  const out: Day[] = [];
  for (let t = Date.parse(first + "T12:00:00Z"); t <= Date.parse(last + "T12:00:00Z") && out.length < 92; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push(byDay.get(day) || { day, delivered: 0, cancelled: 0, revenue: 0 });
  }
  return out;
}

/** Entregas por dia: uma série só (barras), com o valor vendido no tooltip. */
function DaysChart({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map(d => d.delivered + d.cancelled));
  const best = days.reduce<Day | null>((b, d) => !b || d.delivered > b.delivered ? d : b, null);
  return <div className="pt-card pt-stack">
    <div className="pt-between"><h3>Entregas por dia</h3>{best && best.delivered > 0 && <span className="pt-small pt-muted">Melhor dia: {shortDay(best.day)} ({best.delivered})</span>}</div>
    <div className="pt-bars" role="list">
      {days.map(d => {
        const label = `${weekday(d.day)} ${shortDay(d.day)}: ${d.delivered} entregue${d.delivered === 1 ? "" : "s"}${d.cancelled ? `, ${d.cancelled} cancelada${d.cancelled === 1 ? "" : "s"}` : ""}, ${brl(d.revenue)}`;
        return <div key={d.day} className="pt-bar" role="listitem" tabIndex={0} aria-label={label}>
          <span className="pt-bar-tip" aria-hidden="true"><b>{d.delivered} entregas</b>{d.cancelled ? <> · {d.cancelled} canc.</> : null}<br />{brl(d.revenue)}</span>
          <span className="pt-bar-stack">
            {d.cancelled > 0 && <i className="cancel" style={{ height: d.cancelled / max * 100 + "%" }} />}
            <i style={{ height: d.delivered / max * 100 + "%" }} />
          </span>
          {days.length <= 31 && <small>{days.length <= 10 ? weekday(d.day) : d.day.slice(8, 10)}</small>}
        </div>;
      })}
    </div>
    {days.some(d => d.cancelled) && <div className="pt-legend pt-small"><span><i className="route" /> Entregues</span><span><i className="cancel" /> Canceladas</span></div>}
  </div>;
}

/** Horários de pico: pedidos por hora do dia. */
function HoursChart({ hours }: { hours: Hour[] }) {
  const byHour = new Map(hours.map(h => [h.hour, h.orders]));
  const used = hours.length ? [Math.min(...hours.map(h => h.hour)), Math.max(...hours.map(h => h.hour))] : [0, 0];
  const range = Array.from({ length: used[1] - used[0] + 1 }, (_, i) => used[0] + i);
  const max = Math.max(1, ...hours.map(h => h.orders));
  const peak = hours.reduce<Hour | null>((b, h) => !b || h.orders > b.orders ? h : b, null);
  return <div className="pt-card pt-stack">
    <div className="pt-between"><h3>Horários de pico</h3>{peak && <span className="pt-small pt-muted">Pico: {peak.hour}h ({peak.orders} pedidos)</span>}</div>
    <div className="pt-bars pt-bars-hours" role="list">
      {range.map(h => {
        const n = byHour.get(h) || 0;
        return <div key={h} className="pt-bar" role="listitem" tabIndex={0} aria-label={`${h}h: ${n} pedido${n === 1 ? "" : "s"}`}>
          <span className="pt-bar-tip" aria-hidden="true"><b>{h}h</b> · {n} pedido{n === 1 ? "" : "s"}</span>
          <span className="pt-bar-stack"><i className={peak && n === peak.orders ? "" : "soft"} style={{ height: n / max * 100 + "%" }} /></span>
          <small>{h}h</small>
        </div>;
      })}
    </div>
  </div>;
}
