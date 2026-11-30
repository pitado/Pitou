"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AlertTriangle, Check, LocateFixed, Lock, MapPin, Navigation, Phone, Sun } from "lucide-react";
import Art from "../../components/Art";
import PitouLogo from "../../components/PitouLogo";
import BrandLogo from "../../components/BrandLogo";
import BrandFont from "../../components/BrandFont";
import { brandStyle, type Theme } from "../../../lib/brand";
import { amountToCharge, api, brl, paymentText, mapsLinks, phone, statusLabel, time, toPoint } from "../../components/client";
import Radar, { bearingDeg, distanceText } from "../../components/Radar";
import { distanceMeters } from "../../../lib/geo";
import { useKeepAwake } from "./useKeepAwake";

type Order = {
  id: string; number: number | null; customer_name: string; customer_phone: string | null; destination: string;
  destination_latitude: number | null; destination_longitude: number | null; notes: string | null;
  status: "preparing" | "on_route" | "arrived"; customer_ready: boolean; total_amount: number | null; cashback_used: number; created_at: string;
  payment_method: string | null; change_for: number | null; delivery_fee: number | null;
  code_attempts_left?: number;
};
type Data = { courier: { name: string; establishment_name: string; establishment_phone: string | null; logo_url: string | null; brand_color: string | null; theme: Theme | null }; orders: Order[]; today: { delivered: number } };
type Gps = { state: "off" | "starting" | "on" | "error"; accuracy?: number; sentAt?: number; startedAt?: number; message?: string };
const SEND_EVERY_MS = 8000;
/** Sem envio com sucesso por esse tempo, o entregador vê o aviso de que o cliente não está vendo ele. */
const STALE_MS = 30000;
/** Fora da tela por mais que isso, avisamos que o rastreio pode ter parado. */
const AWAY_NOTICE_MS = 20000;

export default function CourierApp({ token }: { token: string }) {
  const base = `/api/courier/${token}`;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [gps, setGps] = useState<Gps>({ state: "off" });
  const watch = useRef<number | null>(null);
  const lastSent = useRef(0);
  const lastPos = useRef<GeolocationCoordinates | null>(null);
  const userStopped = useRef(false);
  const hiddenAt = useRef<number | null>(null);
  const [awayFor, setAwayFor] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const hasRoute = Boolean(data?.orders.some(o => o.status !== "preparing"));
  const hasRouteRef = useRef(hasRoute);
  hasRouteRef.current = hasRoute;
  const dataRef = useRef<Data | null>(null);
  dataRef.current = data;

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
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    if (notify) userStopped.current = true;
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

  const startGps = useCallback((restart = false) => {
    if (!("geolocation" in navigator)) { setGps({ state: "error", message: "Este celular não informa a localização pelo navegador." }); return; }
    if (watch.current !== null) {
      if (!restart) return;
      navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    }
    userStopped.current = false;
    setGps(g => restart && g.state === "on" ? { ...g, startedAt: Date.now() } : { state: "starting", startedAt: Date.now() });
    watch.current = navigator.geolocation.watchPosition(pos => {
      lastPos.current = pos.coords;
      setGps(g => ({ ...g, state: "on", accuracy: Math.round(pos.coords.accuracy) }));
      sendPosition();
    }, err => {
      setGps({ state: "error", message: err.code === 1 ? "Permita o acesso à localização nas configurações do navegador." : "Não foi possível obter o GPS. Tente em local aberto." });
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }, [sendPosition]);
  useEffect(() => () => { if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); }, []);
  // Sem entrega em rota, o GPS para sozinho.
  useEffect(() => { if (data && !hasRoute && watch.current !== null) stopGps(false); }, [data, hasRoute, stopGps]);

  // Se a página recarregou (o celular fechou a aba, por exemplo) no meio de uma entrega e a
  // permissão já foi dada, o GPS volta sozinho, sem o entregador precisar tocar em nada.
  useEffect(() => {
    if (!hasRoute || watch.current !== null || userStopped.current || gps.state !== "off") return;
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions;
    perms?.query({ name: "geolocation" as PermissionName })
      .then(p => { if (p.state === "granted" && hasRouteRef.current && watch.current === null && !userStopped.current) startGps(); })
      .catch(() => {});
  }, [hasRoute, gps.state, startGps]);

  // Tela acesa enquanto houver entrega em rota.
  const awake = useKeepAwake(hasRoute && gps.state !== "off");

  // O navegador congela o GPS quando o Pitou sai da tela. Ao voltar, reinicia a leitura,
  // envia a posição na hora e conta quanto tempo ficou fora.
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") { hiddenAt.current = Date.now(); return; }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      hiddenAt.current = null;
      setNow(Date.now());
      if (!hasRouteRef.current || watch.current === null) return;
      startGps(true);
      sendPosition(true);
      if (away >= AWAY_NOTICE_MS) setAwayFor(away);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [startGps, sendPosition]);

  // Relógio para detectar quando a localização parou de chegar.
  useEffect(() => {
    if (!hasRoute || gps.state === "off") return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [hasRoute, gps.state]);
  const lastOk = Math.max(gps.sentAt ?? 0, gps.startedAt ?? 0) || now;
  const stale = hasRoute && (gps.state === "on" || gps.state === "starting") && now - lastOk > STALE_MS;
  const staleFor = Math.round((now - lastOk) / 1000);

  async function setStatus(o: Order, status: string, code?: string): Promise<boolean> {
    setBusy(o.id); setError("");
    try {
      await api(base, { body: { action: "status", order_id: o.id, status, ...(code ? { code } : {}) } });
      if (status === "on_route") { lastSent.current = 0; userStopped.current = false; startGps(); }
      await load();
      return true;
    } catch (err) { setError((err as Error).message); await load(); return false; }
    finally { setBusy(null); }
  }

  if (!data) return <main className="pt"><div className="pt-narrow">
    <PitouLogo size={36} />
    {error ? <p className="pt-error" role="alert">{error}</p> : <p className="pt-muted">Carregando suas entregas…</p>}
  </div></main>;

  return <main className="pt" style={brandStyle(data.courier.brand_color, data.courier.theme) as CSSProperties}><BrandFont theme={data.courier.theme} /><div className="pt-narrow">
    <div className="pt-brand-head">
      <span className="pt-grow"><BrandLogo logo={data.courier.logo_url} name={data.courier.establishment_name} size={32} /></span>
      <span className={"pt-badge " + (gps.state === "on" ? "on_route" : "")}>{gps.state === "on" ? "Localização ao vivo" : "Localização desligada"}</span>
    </div>
    <div className="pt-hero-card">
      <span className="pt-hero-kicker">Entregas de {data.courier.establishment_name}</span>
      <h1>Olá, {data.courier.name.split(" ")[0]}</h1>
      <p>{data.today.delivered} entregue{data.today.delivered === 1 ? "" : "s"} hoje</p>
      <Art name="joinha" label={false} />
    </div>

    {stale && <div className="pt-error pt-stack" role="alert" style={{ gap: 8 }}>
      <b className="pt-row" style={{ gap: 6 }}><AlertTriangle size={18} aria-hidden="true" /> O cliente não está vendo você no mapa</b>
      <span>Sua localização não chega há {staleFor >= 120 ? `${Math.round(staleFor / 60)} min` : `${staleFor} s`}.
        {gps.message ? ` ${gps.message}` : " Confira se a internet e o GPS estão ligados e deixe esta tela aberta."}</span>
      <button className="pt-btn pt-btn-light pt-btn-sm" style={{ alignSelf: "flex-start", color: "inherit", borderColor: "currentColor" }} onClick={() => { startGps(true); sendPosition(true); }}>Reativar localização</button>
    </div>}
    {awayFor != null && hasRoute && !stale && <div className="pt-notice pt-stack" role="status" style={{ gap: 8 }}>
      <span>O Pitou ficou fora da tela por {awayFor >= 120000 ? `${Math.round(awayFor / 60000)} min` : `${Math.round(awayFor / 1000)} s`} e, nesse tempo, sua localização pode não ter sido enviada. Já voltou a enviar.</span>
      <button className="pt-btn pt-btn-light pt-btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setAwayFor(null)}>Entendi</button>
    </div>}

    <div className="pt-card pt-stack">
      <div className="pt-between">
        <div className="pt-row"><LocateFixed size={20} aria-hidden="true" /><h3>Localização</h3>
          {gps.state === "on" && <span className="pt-badge delivered">Compartilhando</span>}
        </div>
        {gps.state === "off" || gps.state === "error"
          ? <button className="pt-btn pt-btn-sm" onClick={() => startGps()} disabled={!hasRoute}>Compartilhar localização</button>
          : <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => stopGps()}>Parar</button>}
      </div>
      <p className="pt-small pt-muted">
        {!hasRoute ? "Quando você sair com um pedido, sua localização é enviada ao cliente e ao estabelecimento."
          : gps.state === "on" ? `GPS ativo (precisão de ${gps.accuracy} m). Deixe o Pitou aberto na tela durante a entrega.`
          : gps.state === "starting" ? "Ativando o GPS…" : "Ative para o cliente ver você no mapa."}
      </p>
      {gps.message && !stale && <p className="pt-error">{gps.message}</p>}
      {hasRoute && gps.state !== "off" && gps.state !== "error" && <div className="pt-notice pt-stack" style={{ gap: 6 }}>
        <b className="pt-row" style={{ gap: 6 }}><Sun size={16} aria-hidden="true" />
          {awake === "lock" || awake === "video" ? "Tela fica acesa sozinha durante a entrega" : "Para o GPS não parar"}</b>
        <ul className="pt-small" style={{ margin: 0, paddingLeft: 18 }}>
          {awake !== "lock" && awake !== "video" && <li>Este celular não deixou o Pitou manter a tela acesa. Mude o bloqueio automático da tela para 10 min ou &quot;Nunca&quot; enquanto entrega.</li>}
          <li>Não aperte o botão de bloquear. Com a tela apagada, o navegador para de enviar sua localização.</li>
          <li>Se abrir o Waze ou o Google Maps, volte para o Pitou assim que puder. Fora da tela, o cliente para de ver você.</li>
          <li>Desligue a economia de bateria e, se der, deixe o celular no carregador.</li>
        </ul>
      </div>}
    </div>

    {error && <p className="pt-error" role="alert">{error}</p>}
    {data.orders.length === 0 && <div className="pt-card pt-empty"><b>Nenhuma entrega para você agora</b><span>Esta tela atualiza sozinha quando o estabelecimento atribuir um pedido.</span></div>}
    {data.orders.map(o => {
      const point = toPoint(o.destination_latitude, o.destination_longitude);
      const links = mapsLinks(point, o.destination);
      const toCharge = o.payment_method === "pago" ? null : amountToCharge(o);
      const pay = paymentText(o);
      const me = lastPos.current && gps.state === "on" ? { lat: lastPos.current.latitude, lng: lastPos.current.longitude } : null;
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
    <p className="pt-footer-note">Não compartilhe este link. Ele dá acesso às suas entregas.</p>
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
