"use client";

import { can } from "../../lib/roles";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, ClipboardPaste, Copy, MessageCircle, Plus, ShieldCheck, Sparkles, X } from "lucide-react";
import LiveMap from "../components/LiveMap";
import { customerPhone, parseMoney } from "../../lib/cashback";
import { parseOrderText, parsedFieldCount } from "../../lib/orderText";
import { actorLabel, api, brl, phone, statusLabel, time, toPoint, whatsappUrl } from "../components/client";
import type { Order, Overview } from "./types";

type Props = { data: Overview; refresh: () => Promise<void>; goTo: (tab: "entregadores") => void };
const active = (o: Order) => o.status === "preparing" || o.status === "on_route" || o.status === "arrived";
const trackingUrl = (o: Order) => (typeof window === "undefined" ? "" : location.origin) + "/acompanhar/" + o.tracking_token;

export default function OrdersTab({ data, refresh, goTo }: Props) {
  const { orders, today, couriers, establishment } = data;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pastedOrder, setPastedOrder] = useState<string | undefined>(undefined);
  const [created, setCreated] = useState<Order | null>(null);
  const activeOrders = orders.filter(active);
  const finished = orders.filter(o => !active(o));
  const selected = orders.find(o => o.id === selectedId) || activeOrders[0] || finished[0] || null;
  const activeCouriers = couriers.filter(c => c.active);

  // Colar (Ctrl+V) uma mensagem de pedido em qualquer lugar da aba abre o Novo pedido já preenchido.
  useEffect(() => {
    if (creating) return;
    function onPaste(ev: ClipboardEvent) {
      const target = ev.target instanceof Element ? ev.target : null;
      if (target?.closest("input, textarea, select, [contenteditable=true], dialog")) return;
      const value = ev.clipboardData?.getData("text") || "";
      if (value.length < 8 || parsedFieldCount(parseOrderText(value)) < 2) return;
      ev.preventDefault();
      setPastedOrder(value);
      setCreating(true);
    }
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [creating]);

  return <>
    <div className="pt-stats">
      <div className="pt-stat"><b>{today.active}</b><span>Em andamento</span></div>
      <div className="pt-stat"><b>{today.delivered}</b><span>Entregues hoje</span></div>
      <div className="pt-stat"><b>{brl(today.revenue)}</b><span>Vendido hoje</span></div>
      <div className="pt-stat"><b>{brl(today.cashback)}</b><span>Cashback gerado hoje</span></div>
      <div className="pt-stat"><b>{today.avg_minutes != null ? today.avg_minutes + " min" : "–"}</b><span>Tempo médio de entrega</span></div>
    </div>
    {activeCouriers.length === 0 && <div className="pt-notice pt-between">
      {can(data.user.role, "manage") ? <>
        <span>Cadastre seus entregadores para começar a enviar pedidos.</span>
        <button className="pt-btn pt-btn-sm" onClick={() => goTo("entregadores")}>Cadastrar entregadores</button>
      </> : <span>Nenhum entregador cadastrado ainda. Peça ao dono ou gerente para cadastrar.</span>}
    </div>}
    <div className="pt-orders">
      <div className="pt-order-list">
        <button className="pt-btn pt-btn-block" onClick={() => setCreating(true)}><Plus size={18} aria-hidden="true" /> Novo pedido</button>
        <p className="pt-small pt-muted pt-paste-hint">Dica: copie o pedido no WhatsApp e aperte Ctrl+V aqui para preencher sozinho.</p>
        <p className="pt-section-label">Em andamento ({activeOrders.length})</p>
        {activeOrders.length === 0 && <div className="pt-card pt-empty">Nenhuma entrega em andamento.</div>}
        {activeOrders.map(o => <OrderItem key={o.id} order={o} current={selected?.id === o.id} onClick={() => setSelectedId(o.id)} />)}
        {finished.length > 0 && <p className="pt-section-label">Finalizados nas últimas 12 horas</p>}
        {finished.map(o => <OrderItem key={o.id} order={o} current={selected?.id === o.id} onClick={() => setSelectedId(o.id)} />)}
      </div>
      {selected ? <OrderDetail key={selected.id} order={selected} data={data} refresh={refresh} />
        : <div className="pt-card pt-empty"><b>Nenhum pedido ainda</b><span>Crie o primeiro pedido para acompanhar a entrega em tempo real.</span></div>}
    </div>
    {creating && <NewOrderDialog data={data} initialText={pastedOrder} onClose={() => { setCreating(false); setPastedOrder(undefined); }} onCreated={async id => {
      setCreating(false); setPastedOrder(undefined);
      await refresh();
      setSelectedId(id);
      setCreated({ id } as Order);
    }} />}
    {created && <CreatedDialog order={orders.find(o => o.id === created.id) || null} establishmentName={establishment.name} onClose={() => setCreated(null)} />}
  </>;
}

function OrderItem({ order: o, current, onClick }: { order: Order; current: boolean; onClick: () => void }) {
  return <button className="pt-order-item" aria-current={current} onClick={onClick}>
    <div className="pt-between">
      <span className="pt-order-title">{o.number ? `#${o.number} · ` : ""}{o.customer_name}</span>
      <span className={"pt-badge " + o.status}>{o.status === "delivered" && o.code_verified && <ShieldCheck size={13} aria-label="Verificada com código" />}{statusLabel[o.status]}</span>
    </div>
    <span className="pt-order-address">{o.destination}</span>
    <span className="pt-row pt-small pt-muted">
      <span>{time(o.created_at)}</span>
      <span>{o.courier_name ? "· " + o.courier_name : "· sem entregador"}</span>
      {o.total_amount != null && <span>· {brl(o.total_amount)}</span>}
      {o.customer_ready && active(o) && <span style={{ color: "var(--lime)", fontWeight: 700 }}>· cliente pronto</span>}
    </span>
  </button>;
}

function OrderDetail({ order: o, data, refresh }: { order: Order; data: Overview; refresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [updates, setUpdates] = useState<{ status: string; actor_type: string; created_at: string }[]>([]);
  const e = data.establishment;
  const courierPoint = toPoint(o.latitude, o.longitude);
  const destination = toPoint(o.destination_latitude, o.destination_longitude);
  const store = toPoint(e.latitude, e.longitude);
  const isActive = active(o);
  const url = trackingUrl(o);
  const gpsAge = o.location_at ? Math.round((Date.now() - new Date(o.location_at).getTime()) / 1000) : null;

  useEffect(() => {
    api<{ updates: typeof updates }>(`/api/painel/orders/${o.id}`).then(r => setUpdates(r.updates)).catch(() => {});
  }, [o.id, o.updated_at, o.status, o.customer_ready]);

  async function act(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try { await api(`/api/painel/orders/${o.id}`, { method: "PATCH", body }); await refresh(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); setConfirmCancel(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* sem permissão */ }
  }

  return <section className="pt-detail" aria-label="Detalhes do pedido">
    <div className="pt-card pt-stack">
      <div className="pt-between">
        <h2>{o.number ? `Pedido #${o.number}` : "Pedido"} · {o.customer_name}</h2>
        <span className={"pt-badge " + o.status}>{statusLabel[o.status]}</span>
      </div>
      {isActive && <LiveMap courier={o.status !== "preparing" ? courierPoint : null} destination={destination} store={store}
        routeToken={o.status !== "preparing" ? o.tracking_token : null}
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
        {o.total_amount != null && <><dt>Valor</dt><dd>{brl(o.total_amount)}{o.cashback_used > 0 && ` (cliente usou ${brl(o.cashback_used)} de cashback, cobrar ${brl(o.total_amount - o.cashback_used)})`}</dd></>}
        {o.status === "delivered" && o.cashback_earned > 0 && <><dt>Cashback</dt><dd>{brl(o.cashback_earned)} creditado ao cliente</dd></>}
        {o.notes && <><dt>Observações</dt><dd>{o.notes}</dd></>}
        <dt>Criado</dt><dd>{time(o.created_at)}</dd>
      </dl>
      {o.status === "preparing" ? <label className="pt-field"><span>Entregador</span>
        <select value={o.courier_id || ""} disabled={busy} onChange={ev => act({ action: "assign", courier_id: ev.target.value || null })}>
          <option value="">Escolha o entregador</option>
          {data.couriers.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}{c.active_orders ? ` (${c.active_orders} em andamento)` : ""}</option>)}
        </select></label>
        : <dl className="pt-kv"><dt>Entregador</dt><dd>{o.courier_name || "–"}</dd></dl>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      {isActive && <div className="pt-row">
        {o.status === "preparing" && <button className="pt-btn" disabled={busy || !o.courier_id} onClick={() => act({ action: "status", status: "on_route" })}>Saiu para entrega</button>}
        {o.status === "on_route" && <button className="pt-btn pt-btn-light" disabled={busy} onClick={() => act({ action: "status", status: "arrived" })}>Chegou ao destino</button>}
        {o.status !== "preparing" && <button className="pt-btn pt-btn-green" disabled={busy} onClick={() => act({ action: "status", status: "delivered" })}><Check size={17} aria-hidden="true" /> Marcar como entregue</button>}
        {!confirmCancel ? <button className="pt-btn pt-btn-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancelar pedido</button>
          : <><button className="pt-btn pt-btn-danger" disabled={busy} onClick={() => act({ action: "status", status: "cancelled" })}>Confirmar cancelamento</button>
            <button className="pt-btn pt-btn-light" onClick={() => setConfirmCancel(false)}>Voltar</button></>}
      </div>}
    </div>
    {isActive && <div className="pt-card pt-stack">
      <h3>Link de acompanhamento do cliente</h3>
      <div className="pt-copy">
        <input className="pt-input" readOnly value={url} aria-label="Link do cliente" onFocus={ev => ev.currentTarget.select()} />
        <button className="pt-btn pt-btn-light pt-btn-sm" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar"}</button>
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
  </section>;
}

type KnownCustomer = {
  id: string; name: string | null; phone: string; cashback_balance: number;
  last_destination: string | null; last_latitude: number | null; last_longitude: number | null;
};

function NewOrderDialog({ data, initialText, onClose, onCreated }: { data: Overview; initialText?: string; onClose: () => void; onCreated: (id: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [customer, setCustomer] = useState<KnownCustomer | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const lookupVersion = useRef(0);
  const lastPhone = useRef<string | null>(null);
  const [phoneValue, setPhoneValue] = useState("");
  const [name, setName] = useState("");
  const [destination, setDestination] = useState("");
  const [destinationPoint, setDestinationPoint] = useState<{ address: string; lat: number; lng: number } | null>(null);
  const [notes, setNotes] = useState("");
  const [total, setTotal] = useState("");
  const [useCashback, setUseCashback] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(Boolean(initialText));
  const [pasted, setPasted] = useState(initialText || "");
  const [filled, setFilled] = useState<string[] | null>(null);
  const [suggestions, setSuggestions] = useState<KnownCustomer[]>([]);
  const [suggestFor, setSuggestFor] = useState<"phone" | "name" | null>(null);
  const suggestVersion = useRef(0);
  const touched = useRef({ destination: false });
  const pct = data.establishment.cashback_percent;
  const totalNumber = parseMoney(total) || 0;
  const cashbackToUse = useMemo(() => customer && useCashback ? Math.min(customer.cashback_balance, totalNumber) : 0, [customer, useCashback, totalNumber]);

  useEffect(() => { ref.current?.showModal(); if (initialText) applyText(initialText); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function applyKnown(c: KnownCustomer, opts: { overwriteName?: boolean } = {}) {
    if (c.name) setName(old => opts.overwriteName || !old ? c.name || "" : old);
    if (c.last_destination && !touched.current.destination) {
      setDestination(old => old || c.last_destination || "");
      if (c.last_latitude != null && c.last_longitude != null)
        setDestinationPoint({ address: c.last_destination, lat: c.last_latitude, lng: c.last_longitude });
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
      const r = await api<{ customer: KnownCustomer | null }>("/api/painel/customers?phone=" + encodeURIComponent(normalized));
      if (version !== lookupVersion.current) return;
      setCustomer(r.customer);
      if (r.customer) applyKnown(r.customer);
    } catch {
      if (version === lookupVersion.current) { setCustomer(null); lastPhone.current = null; }
    } finally { if (version === lookupVersion.current) setLookingUp(false); }
  }

  function suggest(value: string, field: "phone" | "name") {
    const version = ++suggestVersion.current;
    const q = value.trim();
    if (q.length < 2 || (field === "phone" && q.replace(/\D/g, "").length < 3) || customerPhone(q)) { setSuggestions([]); return; }
    setTimeout(async () => {
      if (version !== suggestVersion.current) return;
      try {
        const r = await api<{ customers: KnownCustomer[] }>("/api/painel/customers?suggest=" + encodeURIComponent(q));
        if (version === suggestVersion.current) { setSuggestions(r.customers); setSuggestFor(field); }
      } catch { /* sugestões são opcionais */ }
    }, 220);
  }

  function pick(c: KnownCustomer) {
    suggestVersion.current++;
    setSuggestions([]);
    setPhoneValue(phone(c.phone));
    applyKnown(c, { overwriteName: true });
    lookup(c.phone);
  }

  function applyText(value: string) {
    const p = parseOrderText(value, { ownNames: [data.establishment.name, data.user.name] });
    const got: string[] = [];
    if (p.phone) { setPhoneValue(phone(p.phone)); lookup(p.phone); got.push("telefone"); }
    if (p.name) { setName(p.name); got.push("nome"); }
    if (p.destination) { setDestination(p.destination); setDestinationPoint(null); touched.current.destination = true; got.push("endereço"); }
    if (p.total != null) { setTotal(p.total.toFixed(2).replace(".", ",")); got.push("valor"); }
    if (p.notes) { setNotes(p.notes); got.push(p.items.length ? "itens e observações" : "observações"); }
    setFilled(got);
  }

  async function pasteFromClipboard() {
    try {
      const value = await navigator.clipboard.readText();
      if (value.trim()) { setPasted(value); setPasteOpen(true); applyText(value); return; }
    } catch { /* navegador sem permissão: a pessoa cola no campo */ }
    setPasteOpen(true);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const point = destinationPoint && destinationPoint.address === destination.trim() ? destinationPoint : null;
    try {
      const r = await api<{ order: { id: string } }>("/api/painel/orders", { body: {
        ...form, cashback_used: cashbackToUse, cashback_customer_id: cashbackToUse > 0 ? customer?.id : undefined,
        destination_latitude: point?.lat, destination_longitude: point?.lng,
      } });
      onCreated(r.order.id);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  const suggestionList = (field: "phone" | "name") => suggestFor === field && suggestions.length > 0 && <ul className="pt-suggest" role="listbox" aria-label="Clientes já atendidos">
    {suggestions.map(c => <li key={c.id}><button type="button" role="option" aria-selected="false" onMouseDown={ev => ev.preventDefault()} onClick={() => pick(c)}>
      <b>{c.name || phone(c.phone)}</b>
      <span>{phone(c.phone)}{c.last_destination ? " · " + c.last_destination : ""}</span>
    </button></li>)}
  </ul>;

  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <form onSubmit={submit}>
      <div className="pt-between"><h2>Novo pedido</h2><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
      <div className="pt-paste">
        <div className="pt-between">
          <span className="pt-paste-title"><ClipboardPaste size={17} aria-hidden="true" /> Pedido do WhatsApp</span>
          <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={pasteFromClipboard}>Colar mensagem</button>
        </div>
        {!pasteOpen && <p className="pt-small pt-muted">Copie a conversa do cliente no WhatsApp e cole aqui. O Pitou preenche nome, telefone, endereço, valor e itens.</p>}
        {pasteOpen && <textarea className="pt-input" aria-label="Mensagem do cliente" rows={4} autoFocus={!initialText} value={pasted}
          placeholder="Cole aqui a mensagem do cliente…"
          onChange={ev => { setPasted(ev.target.value); applyText(ev.target.value); }} />}
        {filled && (filled.length
          ? <p className="pt-small pt-paste-ok"><Sparkles size={14} aria-hidden="true" /> Preenchido: {filled.join(", ")}. Confira antes de criar.</p>
          : <p className="pt-small pt-muted">Não encontrei dados de pedido nessa mensagem. Preencha os campos abaixo.</p>)}
      </div>
      <label className="pt-field pt-suggest-wrap"><span>Telefone do cliente (WhatsApp)</span>
        <input name="customer_phone" inputMode="tel" autoComplete="off" placeholder="(44) 99999-0000" value={phoneValue}
          onBlur={ev => { lookup(ev.target.value); setTimeout(() => setSuggestions([]), 150); }}
          onChange={ev => { setPhoneValue(ev.target.value); lookup(ev.target.value); suggest(ev.target.value, "phone"); }} />
        {suggestionList("phone")}
      </label>
      {customer && <p className="pt-small pt-muted">Cliente conhecido{customer.last_destination ? ". Endereço do último pedido preenchido." : "."}</p>}
      {customer && customer.cashback_balance > 0 && <label className="pt-check pt-notice">
        <input type="checkbox" checked={useCashback} onChange={ev => setUseCashback(ev.target.checked)} />
        <span>Cliente tem {brl(customer.cashback_balance)} de cashback. Usar neste pedido{cashbackToUse > 0 ? ` (${brl(cashbackToUse)})` : ""}?</span>
      </label>}
      <label className="pt-field pt-suggest-wrap"><span>Nome do cliente</span>
        <input name="customer_name" required minLength={2} maxLength={90} autoComplete="off" value={name}
          onBlur={() => setTimeout(() => setSuggestions([]), 150)}
          onChange={ev => { setName(ev.target.value); if (!customer) suggest(ev.target.value, "name"); }} />
        {suggestionList("name")}
      </label>
      <label className="pt-field"><span>Endereço de entrega</span>
        <input name="destination" required minLength={5} maxLength={240} placeholder="Rua, número, bairro, cidade" value={destination}
          onChange={ev => { setDestination(ev.target.value); touched.current.destination = true; }} /></label>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Valor do pedido (R$)</span><input name="total_amount" inputMode="decimal" placeholder="0,00" value={total} onChange={ev => setTotal(ev.target.value)} /></label>
        <label className="pt-field"><span>Entregador</span>
          <select name="courier_id" defaultValue="">
            <option value="">Escolher depois</option>
            {data.couriers.filter(c => c.active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <label className="pt-field"><span>Observações</span><textarea name="notes" maxLength={300} placeholder="Itens, troco, ponto de referência, interfone…" value={notes} onChange={ev => setNotes(ev.target.value)} /></label>
      {pct > 0 && <p className="pt-small pt-muted">Com telefone e valor, o cliente ganha {pct.toLocaleString("pt-BR")}% de cashback quando a entrega for concluída.</p>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block" disabled={busy || lookingUp}>{busy ? "Criando…" : lookingUp ? "Consultando cliente…" : "Criar pedido"}</button>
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
        <button className="pt-btn pt-btn-light" onClick={() => navigator.clipboard?.writeText(url).catch(() => {})}><Copy size={16} /> Copiar link</button>
        <button className="pt-btn" onClick={onClose}>Pronto</button>
      </div>
    </div>
  </dialog>;
}
