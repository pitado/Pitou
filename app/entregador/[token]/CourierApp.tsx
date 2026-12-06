"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, LocateFixed, Lock, LogOut, MapPin, Navigation, Phone } from "lucide-react";
import Art from "../../components/Art";
import PitouLogo from "../../components/PitouLogo";
import BrandLogo from "../../components/BrandLogo";
import BrandFont from "../../components/BrandFont";
import { brandStyle, type Theme } from "../../../lib/brand";
import { amountToCharge, api, brl, paymentText, mapsLinks, phone, statusLabel, time, toPoint } from "../../components/client";
import Radar, { bearingDeg, distanceText } from "../../components/Radar";
import { distanceMeters } from "../../../lib/geo";
import { nativeApp, nativeTracking, useInApp } from "../../components/nativeApp";

type Order = {
  id: string; number: number | null; customer_name: string; customer_phone: string | null; destination: string;
  destination_latitude: number | null; destination_longitude: number | null; notes: string | null;
  status: "preparing" | "on_route" | "arrived"; customer_ready: boolean; total_amount: number | null; cashback_used: number; created_at: string;
  payment_method: string | null; change_for: number | null; delivery_fee: number | null;
  code_attempts_left?: number;
};
type Data = { courier: { name: string; establishment_name: string; establishment_phone: string | null; logo_url: string | null; brand_color: string | null; theme: Theme | null }; orders: Order[]; today: { delivered: number } };
type Gps = { state: "off" | "starting" | "on" | "error"; accuracy?: number; sentAt?: number; message?: string };
type WakeLock = { release: () => Promise<void> };
const SEND_EVERY_MS = 8000;

export default function CourierApp({ token }: { token: string }) {
  const base = `/api/courier/${token}`;
  const inApp = useInApp();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [gps, setGps] = useState<Gps>({ state: "off" });
  const watch = useRef<number | null>(null);
  const lastSent = useRef(0);
  const lastPos = useRef<GeolocationCoordinates | null>(null);
  const wakeLock = useRef<WakeLock | null>(null);
  const hasRoute = Boolean(data?.orders.some(o => o.status !== "preparing"));
  const hasRouteRef = useRef(hasRoute);
  hasRouteRef.current = hasRoute;
  const dataRef = useRef<Data | null>(null);
  dataRef.current = data;
  // Dentro do app Android, quem envia a localização é o próprio app (funciona com a tela bloqueada).
  const native = useRef(false);
  const nativeSince = useRef(0);
  const nativePos = useRef<{ lat: number; lng: number } | null>(null);

  const load = useCallback(async () => {
    try { setData(await api<Data>(base)); setError(""); }
    catch (err) { setError((err as Error).message); }
  }, [base]);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 10000);
    return () => clearInterval(t);
  }, [load]);

  const stopGps = useCallback(async (notify = true) => {
    if (native.current) { nativeApp()?.stopTracking(); native.current = false; }
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
    setGps({ state: "off" });
    if (notify) await api(base, { body: { action: "stop", order_id: data?.orders[0]?.id } }).catch(() => {});
  }, [base, data]);

  // Envia a última posição conhecida, no máximo a cada SEND_EVERY_MS. Também roda num intervalo,
  // porque o celular parado pode não disparar novas leituras de GPS.
  const sendPosition = useCallback(async (force = false) => {
    const pos = lastPos.current;
    if (!pos || !hasRouteRef.current || (!force && Date.now() - lastSent.current < SEND_EVERY_MS)) return;
    const orderId = dataRef.current?.orders.find(o => o.status !== "preparing")?.id;
    if (!orderId) return;
    lastSent.current = Date.now();
    try {
      await api(base, { body: { action: "location", order_id: orderId, latitude: pos.latitude, longitude: pos.longitude, accuracy_m: Math.min(pos.accuracy, 10000) } });
      setGps(g => ({ ...g, sentAt: Date.now(), message: undefined }));
    } catch (err) { setGps(g => ({ ...g, message: (err as Error).message })); }
  }, [base]);
  useEffect(() => {
    if (gps.state !== "on" || !hasRoute) return;
    sendPosition(true);
    const t = setInterval(() => sendPosition(), SEND_EVERY_MS + 500);
    return () => clearInterval(t);
  }, [gps.state, hasRoute, sendPosition]);

  const startGps = useCallback(() => {
    const app = nativeApp();
    if (app && app.startTracking(token)) {
      native.current = true; nativeSince.current = Date.now();
      setGps({ state: "starting" });
      return;
    }
    if (!("geolocation" in navigator)) { setGps({ state: "error", message: "Este celular não informa a localização pelo navegador." }); return; }
    if (watch.current !== null) return;
    setGps({ state: "starting" });
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLock> } };
    nav.wakeLock?.request("screen").then(l => { wakeLock.current = l; }).catch(() => {});
    watch.current = navigator.geolocation.watchPosition(pos => {
      lastPos.current = pos.coords;
      setGps(g => ({ ...g, state: "on", accuracy: Math.round(pos.coords.accuracy) }));
      sendPosition();
    }, err => {
      setGps({ state: "error", message: err.code === 1 ? "Permita o acesso à localização nas configurações do navegador." : "Não foi possível obter o GPS. Tente em local aberto." });
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }, [sendPosition, token]);
  // App Android: acompanha o envio feito pelo app e retoma o rastreio que já estava ligado.
  useEffect(() => {
    if (!nativeApp()) return;
    const sync = () => {
      const s = nativeTracking();
      if (!s) return;
      if (s.running && s.token === token) {
        native.current = true;
        nativePos.current = s.latitude != null && s.longitude != null ? { lat: s.latitude, lng: s.longitude } : null;
        setGps({ state: "on", accuracy: s.accuracy ?? undefined, sentAt: s.sentAt || undefined, message: s.error ?? undefined });
      } else if (native.current && Date.now() - nativeSince.current > 15000) {
        native.current = false;
        setGps({ state: "error", message: s.error || "Permita a localização para o app Pitou e toque em Compartilhar localização." });
      }
    };
    sync();
    const t = setInterval(sync, 3000);
    return () => clearInterval(t);
  }, [token]);
  useEffect(() => () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); }, []);
  // Sem entrega em rota, o GPS para sozinho.
  useEffect(() => { if (data && !hasRoute && (watch.current !== null || native.current)) stopGps(false); }, [data, hasRoute, stopGps]);

  async function setStatus(o: Order, status: string, code?: string): Promise<boolean> {
    setBusy(o.id); setError("");
    try {
      await api(base, { body: { action: "status", order_id: o.id, status, ...(code ? { code } : {}) } });
      if (status === "on_route") { lastSent.current = 0; startGps(); }
      await load();
      return true;
    } catch (err) { setError((err as Error).message); await load(); return false; }
    finally { setBusy(null); }
  }

  async function leave() {
    await stopGps(false);
    location.replace("/entrar?entregador");
  }

  if (!data) return <main className="pt"><div className="pt-narrow">
    <PitouLogo size={36} />
    {error ? <p className="pt-error" role="alert">{error}</p> : <p className="pt-muted">Carregando suas entregas…</p>}
    {error && inApp && <button className="pt-btn pt-btn-block" onClick={() => location.replace("/entrar?entregador")}>Entrar com código</button>}
  </div></main>;

  return <main className="pt" style={brandStyle(data.courier.brand_color, data.courier.theme) as CSSProperties}><BrandFont theme={data.courier.theme} /><div className="pt-narrow">
    <div className="pt-brand-head">
      <span className="pt-grow"><BrandLogo logo={data.courier.logo_url} name={data.courier.establishment_name} size={32} /></span>
      <span className={"pt-badge " + (gps.state === "on" ? "on_route" : "")}>{gps.state === "on" ? "Localização ao vivo" : "Localização desligada"}</span>
      {inApp && <button className="pt-icon-ghost" onClick={leave} aria-label="Sair do app de entregador" title="Sair"><LogOut size={17} aria-hidden="true" /></button>}
    </div>
    <div className="pt-hero-card">
      <span className="pt-hero-kicker">Entregas de {data.courier.establishment_name}</span>
      <h1>Olá, {data.courier.name.split(" ")[0]}</h1>
      <p>{data.today.delivered} entregue{data.today.delivered === 1 ? "" : "s"} hoje</p>
      <Art name="joinha" label={false} />
    </div>

    <div className="pt-card pt-stack">
      <div className="pt-between">
        <div className="pt-row"><LocateFixed size={20} aria-hidden="true" /><h3>Localização</h3>
          {gps.state === "on" && <span className="pt-badge delivered">Compartilhando</span>}
        </div>
        {gps.state === "off" || gps.state === "error"
          ? <button className="pt-btn pt-btn-sm" onClick={startGps} disabled={!hasRoute}>Compartilhar localização</button>
          : <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => stopGps()}>Parar</button>}
      </div>
      <p className="pt-small pt-muted">
        {!hasRoute ? "Quando você sair com um pedido, sua localização é enviada ao cliente e ao estabelecimento."
          : gps.state === "on" ? (native.current
            ? `GPS ativo${gps.accuracy ? ` (precisão de ${gps.accuracy} m)` : ""}. Pode bloquear a tela ou abrir o Waze: o app continua enviando.`
            : `GPS ativo (precisão de ${gps.accuracy} m). Mantenha esta tela aberta durante a entrega.`)
          : gps.state === "starting" ? "Ativando o GPS…" : "Ative para o cliente ver você no mapa."}
      </p>
      {gps.message && <p className="pt-error">{gps.message}</p>}
    </div>

    {error && <p className="pt-error" role="alert">{error}</p>}
    {data.orders.length === 0 && <div className="pt-card pt-empty"><b>Nenhuma entrega para você agora</b><span>Esta tela atualiza sozinha quando o estabelecimento atribuir um pedido.</span></div>}
    {data.orders.map(o => {
      const point = toPoint(o.destination_latitude, o.destination_longitude);
      const links = mapsLinks(point, o.destination);
      const toCharge = o.payment_method === "pago" ? null : amountToCharge(o);
      const pay = paymentText(o);
      const me = gps.state !== "on" ? null
        : native.current ? nativePos.current
        : lastPos.current ? { lat: lastPos.current.latitude, lng: lastPos.current.longitude } : null;
      const dist = point && me ? distanceMeters(me, point) : null;
      const step = o.status === "arrived" ? 3 : 2;
      return <div key={o.id} className="pt-card pt-stack">
        {o.status !== "preparing" && <div className="pt-courier-encontro">
          <div className="pt-steps-head"><b>{o.status === "arrived" ? "No destino" : "Em rota"}</b>{o.number && <span className="pt-muted"> #{o.number}</span>}<span className="pt-grow" /><span className="pt-muted">Etapa {step} de 4</span></div>
          <div className="pt-steps" aria-hidden="true">{[1, 2, 3, 4].map(i => <i key={i} data-done={i < step ? "" : undefined} data-now={i === step ? "" : undefined} />)}</div>
          <p className="pt-encontro-distance">{dist != null ? distanceText(dist).replace(/^m/, "M") : "Ative a localização"}</p>
          {dist != null && point && me && <div className="pt-radar-box"><Radar distance={dist} centerLabel={o.customer_name.split(" ")[0]} dotLabel="Você" bearing={bearingDeg(point, me)} /></div>}
        </div>}
        <div className="pt-between">
          <h2>{o.number ? `#${o.number} · ` : ""}{o.customer_name}</h2>
          <span className={"pt-badge " + o.status}>{statusLabel[o.status]}</span>
        </div>
        {o.customer_ready && <p className="pt-success">O cliente está pronto para receber.</p>}
        <p className="pt-row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}><MapPin size={18} style={{ flex: "none", marginTop: 2 }} aria-hidden="true" /> <span>{o.destination}</span></p>
        {o.notes && <p className="pt-notice">{o.notes}</p>}
        <dl className="pt-kv">
          {toCharge != null && <><dt>Cobrar</dt><dd><b>{brl(toCharge)}</b>{o.cashback_used > 0 && <span className="pt-muted"> (já descontado {brl(o.cashback_used)} de cashback)</span>}{o.delivery_fee ? <span className="pt-muted"> (com {brl(o.delivery_fee)} de entrega)</span> : null}</dd></>}
          {pay && <><dt>Pagamento</dt><dd><b>{pay}</b></dd></>}
          <dt>Pedido feito</dt><dd>{time(o.created_at)}</dd>
        </dl>
        <div className="pt-row">
          <a className="pt-btn pt-btn-light pt-btn-sm" href={links.waze} target="_blank" rel="noreferrer"><Navigation size={15} /> Waze</a>
          <a className="pt-btn pt-btn-light pt-btn-sm" href={links.google} target="_blank" rel="noreferrer"><Navigation size={15} /> Google Maps</a>
          {o.customer_phone && <a className="pt-btn pt-btn-light pt-btn-sm" href={"tel:" + o.customer_phone}><Phone size={15} /> {phone(o.customer_phone)}</a>}
        </div>
        {o.status === "preparing" && <button className="pt-btn pt-btn-block" disabled={busy === o.id} onClick={() => setStatus(o, "on_route")}>Saí para entrega</button>}
        {o.status === "on_route" && <button className="pt-btn pt-btn-light pt-btn-block" disabled={busy === o.id} onClick={() => setStatus(o, "arrived")}>Cheguei no endereço</button>}
        {o.status !== "preparing" && <CodeEntry
          attemptsLeft={o.code_attempts_left ?? 5}
          busy={busy === o.id}
          onSubmit={code => setStatus(o, "delivered", code)} />}
      </div>;
    })}
    {!inApp && <p className="pt-footer-note">Não compartilhe este link. Ele dá acesso às suas entregas.</p>}
  </div></main>;
}

/** O entregador digita o código que o cliente fala na hora da entrega. Sem ele, a entrega não é concluída. */
function CodeEntry({ attemptsLeft, busy, onSubmit }: {
  attemptsLeft: number; busy: boolean; onSubmit: (code: string) => Promise<boolean>;
}) {
  const [code, setCode] = useState("");
  const blocked = attemptsLeft <= 0;
  async function submit() {
    if (code.length !== 4 || busy) return;
    if (!(await onSubmit(code))) setCode("");
  }
  return <><div className="pt-code-entry">
    <div className="pt-code-entry-head">
      <b>Código de entrega</b>
      {attemptsLeft < 5 && !blocked && <span className="pt-distance">{attemptsLeft} tentativa{attemptsLeft === 1 ? "" : "s"}</span>}
    </div>
    {blocked ? <p className="pt-notice"><Lock size={15} aria-hidden="true" /> Muitas tentativas com o código errado. Peça ao estabelecimento para concluir a entrega.</p> : <>
            <label className="pt-code-boxes">
        {[0, 1, 2, 3].map(i => <span key={i} data-filled={code[i] ? "" : undefined} data-cursor={i === Math.min(code.length, 3) ? "" : undefined} aria-hidden="true">{code[i] || ""}</span>)}
        <input value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={4} aria-label="Código de entrega de 4 dígitos"
          onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          onKeyDown={e => { if (e.key === "Enter") submit(); }} />
      </label>
      <p className="pt-small">Peça ao cliente o código de 4 dígitos, pessoalmente.</p>
    </>}
  </div>
  {!blocked && <button className="pt-btn pt-btn-green pt-btn-block pt-btn-lg" disabled={busy || code.length !== 4} onClick={submit}><Check size={20} /> Concluir entrega</button>}
  </>;
}
