"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { GeoJSONSource, Map as LibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map-markers.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { LocateFixed } from "lucide-react";
import { loadMapEngine, webglAvailable } from "./maplibre";
import { collapseAttribution, headingDeg, motoSvg, moveMoto, storeSvg } from "./mapMarkers";
import { cumulative, project, remainingEta, slice, travelPath, type LngLat } from "../../lib/route-geometry";

type Point = { lat: number; lng: number };
type Props = {
  courier?: Point | null;
  destination?: Point | null;
  store?: Point | null;
  /** Token de acompanhamento: com ele o mapa pede rota e previsão ao servidor (Mapbox, se configurado). */
  routeToken?: string | null;
  emptyText?: string;
  height?: number;
  /** Logo do estabelecimento (aba Sua marca): vai no pino da loja e no baú da moto. */
  logo?: string | null;
  /** Demonstração: pede ao servidor a rota de exemplo (passo do trajeto) no lugar de um pedido real. */
  demoStep?: number | null;
  /** Rota de reserva (lng, lat) desenhada enquanto o servidor não devolve uma rota por ruas. Memorize o array. */
  fallbackLine?: [number, number][] | null;
  /** Só move o mapa com dois dedos: evita prender a rolagem da página quando o mapa está no meio dela. */
  cooperative?: boolean;
  /** Margem usada ao enquadrar os pontos (padrão: 80/80/60/90). */
  fitPadding?: { top: number; bottom: number; left: number; right: number };
  /** Chips extras no topo, ao lado da previsão de chegada. */
  chips?: ReactNode;
  /** Classe extra no contêiner (ex.: pt-map-fill para ocupar o espaço do pai). */
  className?: string;
  /** Avisa quando a previsão de chegada muda (null quando não há rota por ruas). */
  onRoute?: (route: { minutes: number; distanceKm: number } | null) => void;
  /** Quando o GPS do entregador mandou a última posição: depois de 45 s a moto fica cinza e o mapa avisa. */
  updatedAt?: string | null;
};
type Route = { minutes: number; distanceKm: number; points: LngLat[]; cum: number[]; total: number };

// Recalcula a rota quando o entregador sai dela (mais de 60 m) e, no máximo, a cada 2 min para
// atualizar o trânsito. Antes, uma consulta a cada ~110 m andados.
const OFF_ROUTE_M = 60, REROUTE_MIN_MS = 20000, ROUTE_REFRESH_MS = 120000, STALE_MS = 45000;
type GeoData = Parameters<GeoJSONSource["setData"]>[0];
const emptyData = { type: "FeatureCollection", features: [] } as GeoData;
const lineData = (coordinates: LngLat[]) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } }) as GeoData;

const cooperativeText = {
  "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl + rolagem para aproximar o mapa",
  "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + rolagem para aproximar o mapa",
  "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
};

// Marcadores no estilo do mapa ilustrado da home (CityMap): o destino é um pino limão com
// pulso no chão; o entregador é um círculo limão com halo e seta.
function markerElement(kind: "courier" | "destination" | "store", label: string, logo?: string | null) {
  const el = document.createElement("div");
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", label);
  el.className = kind === "destination" ? "pt-marker-pin" : kind === "courier" ? "pt-moto-marker" : "pt-store-marker";
  el.innerHTML = kind === "destination" ? PIN_SVG
    : kind === "courier" ? `<span class="pt-marker-halo"></span><div class="pt-moto-rot">${motoSvg(undefined, logo)}</div>`
    : storeSvg(logo);
  return el;
}

export const PIN_SVG = '<span class="pt-pin-pulse"></span><span class="pt-pin-pulse b"></span><svg class="pt-pin" viewBox="-19 -52 38 56" aria-hidden="true"><ellipse cy="1" rx="9" ry="3.5" fill="#000" fill-opacity=".55"/><path d="M0 0 C-4 -9 -16 -16 -16 -31 A16 16 0 1 1 16 -31 C16 -16 4 -9 0 0 Z" fill="var(--lime, #C3EA5C)" stroke="#05070C" stroke-width="3" stroke-linejoin="round"/><path d="M-9 -40 A11 11 0 0 1 4 -43" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/><circle cy="-31" r="7" fill="#05070C"/><circle cy="-31" r="2.8" fill="var(--lime, #C3EA5C)"/></svg>';

// Cores do mapa ilustrado da home, aplicadas no mapa real.
export const MAP_COLORS = {
  ground: "#0C0F16", block: "#131824", building: "#1C2230", buildingSide: "#0A0D14",
  water: "#0F2635", waterLine: "#183447", park: "#141E15", parkDeep: "#1A2918",
  roadMain: "#252D3D", roadMinor: "#1D2432", roadCasing: "#0A0D14", rail: "#1B2130", boundary: "#2A3142",
  label: "#9AA4BA", labelWater: "#5E8FA8", halo: "#0B0E15",
};

// Pinta o mapa base (OpenFreeMap Positron) com as cores do Pitou: fundo escuro, ruas
// discretas, verde só nos parques, prédios em leve relevo. Funciona pelo tipo de camada,
// então não depende dos nomes exatos.
export function paintPitou(map: LibreMap) {
  const c = MAP_COLORS;
  const set = (id: string, prop: string, value: unknown) => { try { map.setPaintProperty(id, prop as never, value as never); } catch { /* camada sem essa propriedade */ } };
  const lay = (id: string, prop: string, value: unknown) => { try { map.setLayoutProperty(id, prop as never, value as never); } catch { /* idem */ } };
  let buildingLayer: { source: string; sourceLayer?: string; before?: string } | null = null;
  const layers = map.getStyle().layers || [];
  layers.forEach((layer, i) => {
    const id = layer.id, name = (id + " " + ("source-layer" in layer ? layer["source-layer"] || "" : "")).toLowerCase();
    if (layer.type === "background") set(id, "background-color", c.ground);
    else if (layer.type === "fill") {
      const color = /water|ocean|lake|river/.test(name) ? c.water
        : /wood|forest/.test(name) ? c.parkDeep
        : /park|grass|landcover|green|garden|cemetery|pitch/.test(name) ? c.park
        : /building/.test(name) ? c.building : c.block;
      // No Mapbox os parques ficam dentro da camada "landuse", separados pela classe.
      const value = color === c.block && /landuse|landcover/.test(name)
        ? ["match", ["get", "class"], ["park", "grass", "garden", "pitch", "cemetery", "scrub"], c.park, ["wood", "forest"], c.parkDeep, c.block]
        : color;
      set(id, "fill-color", value); set(id, "fill-outline-color", value); set(id, "fill-opacity", 1);
      if (/building/.test(name) && "source" in layer && !buildingLayer) buildingLayer = { source: layer.source as string, sourceLayer: layer["source-layer"], before: layers[i + 1]?.id };
    } else if (layer.type === "fill-extrusion") set(id, "fill-extrusion-color", c.building);
    else if (layer.type === "line") {
      const color = /water|river|stream|canal/.test(name) ? c.waterLine
        : /boundary|admin/.test(name) ? c.boundary
        : /rail/.test(name) ? c.rail
        : /casing|outline|-case/.test(name) ? c.roadCasing
        : /motorway|trunk|primary|major|secondary/.test(name) ? c.roadMain : c.roadMinor;
      set(id, "line-color", color);
    } else if (layer.type === "symbol") {
      const road = /road|highway|street|transportation/.test(name);
      set(id, "text-color", /water/.test(name) ? c.labelWater : c.label);
      // Nomes de bairro e cidade mais discretos, para a rota e a moto aparecerem primeiro.
      const place = /place|settlement|subdivision|neighbo|suburb|district/.test(name);
      set(id, "text-opacity", road ? .7 : place ? .4 : .8);
      set(id, "text-halo-color", c.halo);
      set(id, "text-halo-width", 1.4);
      set(id, "icon-opacity", .5);
      if (road) { lay(id, "text-transform", "uppercase"); lay(id, "text-letter-spacing", .12); }
    }
  });
  // Prédios em relevo a partir do zoom de rua, como os quarteirões do mapa da home.
  const b = buildingLayer as { source: string; sourceLayer?: string; before?: string } | null;
  if (b && !map.getLayer("pt-buildings-3d")) {
    try {
      map.addLayer({
        id: "pt-buildings-3d", type: "fill-extrusion", source: b.source, ...(b.sourceLayer ? { "source-layer": b.sourceLayer } : {}), minzoom: 14.5,
        paint: {
          "fill-extrusion-color": c.building,
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14.5, 0, 15.5, ["coalesce", ["get", "render_height"], ["get", "height"], 9]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0],
          "fill-extrusion-opacity": .92,
          "fill-extrusion-vertical-gradient": true,
        },
      } as never, b.before);
    } catch { /* estilo sem prédios */ }
  }
}

/** Trecho já percorrido: traço cinza discreto, por baixo da rota que falta. */
function addDoneLayer(map: LibreMap, sourceId: string) {
  map.addLayer({ id: sourceId, type: "line", source: sourceId, paint: { "line-color": "#5B6478", "line-width": 4, "line-opacity": .55, "line-dasharray": [1.5, 1.5] }, layout: { "line-cap": "round", "line-join": "round" } });
}

/** Camadas da rota no estilo Pitou: brilho limão, contorno escuro, linha limão e pontos. */
export function addRouteLayers(map: LibreMap, sourceId: string, lime: string) {
  const round = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer({ id: sourceId + "-glow", type: "line", source: sourceId, paint: { "line-color": lime, "line-width": 18, "line-blur": 12, "line-opacity": .5 }, layout: round });
  map.addLayer({ id: sourceId + "-casing", type: "line", source: sourceId, paint: { "line-color": "#05070C", "line-width": 12, "line-opacity": .8 }, layout: round });
  map.addLayer({ id: sourceId, type: "line", source: sourceId, paint: { "line-color": lime, "line-width": 7 }, layout: round });
  map.addLayer({ id: sourceId + "-dots", type: "line", source: sourceId, paint: { "line-color": "#0B1208", "line-width": 2.5, "line-opacity": .4, "line-dasharray": [0, 4] }, layout: round });
}

export default function LiveMap({ courier, destination, store, routeToken, emptyText, height, logo, demoStep, fallbackLine, cooperative, fitPadding, chips, className, onRoute, updatedAt }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const padding = useRef(fitPadding);
  padding.current = fitPadding;
  const routeCallback = useRef(onRoute);
  routeCallback.current = onRoute;
  const map = useRef<LibreMap | null>(null);
  const markers = useRef<Partial<Record<"courier" | "destination" | "store", Marker>>>({});
  const fitted = useRef("");
  const [ready, setReady] = useState(false);
  const [styleReady, setStyleReady] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const routeRef = useRef<Route | null>(null);
  routeRef.current = route;
  // Previsão ao vivo: a previsão do servidor encolhe conforme a moto anda pela rota.
  const [live, setLive] = useState<{ minutes: number; km: number } | null>(null);
  const liveAt = useRef(0);
  // Câmera: acompanha a entrega até a pessoa mexer no mapa; aí aparece o botão Centralizar.
  const [following, setFollowing] = useState(true);
  const followingRef = useRef(true);
  followingRef.current = following;
  const [now, setNow] = useState(() => Date.now());
  const hasPoint = Boolean(courier || destination || store);
  const firstPoint = useRef<Point | null>(null);
  firstPoint.current = courier || destination || store || null;
  const destRef = useRef(destination);
  destRef.current = destination;
  const courierRef = useRef(courier);
  courierRef.current = courier;
  const fallbackRef = useRef(fallbackLine);
  fallbackRef.current = fallbackLine;

  useEffect(() => {
    if (!hasPoint || map.current || !box.current) return;
    if (!webglAvailable()) { setNoWebgl(true); return; }
    let cancelled = false;
    (async () => {
      const { lib, style } = await loadMapEngine();
      if (cancelled || !box.current || !firstPoint.current) return;
      const center = firstPoint.current;
      let instance: LibreMap;
      try {
        instance = new lib.Map({
          container: box.current,
          style,
          center: [center.lng, center.lat],
          zoom: 14,
          pitch: 35,
          maxPitch: 60,
          attributionControl: false,
          ...(cooperative ? { cooperativeGestures: true, locale: cooperativeText } : {}),
        });
      } catch { setNoWebgl(true); return; }
      instance.addControl(new lib.AttributionControl({ compact: true }), "bottom-left");
      instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
      // Norte sempre para cima: a moto gira, o mapa não.
      instance.dragRotate.disable();
      instance.touchZoomRotate.disableRotation();
      // Só gestos da pessoa (com originalEvent) desligam o acompanhamento automático.
      const byUser = (e: { originalEvent?: unknown }) => { if (e.originalEvent) setFollowing(false); };
      instance.on("dragstart", byUser);
      instance.on("zoomstart", byUser);
      instance.on("load", () => {
        if (box.current) collapseAttribution(box.current);
        paintPitou(instance);
        instance.addSource("route-done", { type: "geojson", data: emptyData });
        addDoneLayer(instance, "route-done");
        instance.addSource("route", { type: "geojson", data: emptyData });
        addRouteLayers(instance, "route", (box.current && getComputedStyle(box.current).getPropertyValue("--lime").trim()) || "#C3EA5C");
        setStyleReady(true);
      });
      map.current = instance;
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [hasPoint]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  // Relógio para o aviso de GPS parado.
  useEffect(() => {
    if (!updatedAt) return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [updatedAt]);
  const gpsAge = updatedAt ? Math.max(0, now - new Date(updatedAt).getTime()) : 0;
  const stale = Boolean(courier && updatedAt && gpsAge > STALE_MS);
  const staleRef = useRef(stale);
  staleRef.current = stale;

  // Desenha a rota a partir da posição da moto: o que falta em limão, o que já passou em cinza.
  const drawProgress = useCallback((p: LngLat | null) => {
    const instance = map.current, r = routeRef.current;
    const todo = instance?.getSource("route") as GeoJSONSource | undefined;
    const done = instance?.getSource("route-done") as GeoJSONSource | undefined;
    if (!todo || !done) return;
    const line = r?.points ?? fallbackRef.current;
    if (!line || line.length < 2) { todo.setData(emptyData); done.setData(emptyData); return; }
    const cum = r?.cum ?? cumulative(line);
    const pr = p ? project(line, p, cum) : null;
    if (!pr) { todo.setData(lineData(line)); done.setData(emptyData); return; }
    const total = cum[cum.length - 1];
    todo.setData(lineData([p!, ...slice(line, pr.along, total, cum).slice(1)]));
    done.setData(pr.along > 5 ? lineData(slice(line, 0, pr.along, cum)) : emptyData);
    if (r) {
      const t = performance.now();
      if (t - liveAt.current > 1000) { liveAt.current = t; setLive(remainingEta(r.minutes, r.total, total - pr.along + pr.off)); }
    }
  }, []);
  // Enquadra a moto, o destino e a loja.
  const frame = useCallback(async (animate: boolean) => {
    const instance = map.current;
    if (!instance) return;
    const { lib } = await loadMapEngine();
    const pts = [markers.current.courier, markers.current.destination, markers.current.store].filter(Boolean).map(m => m!.getLngLat());
    if (!pts.length) return;
    if (pts.length === 1) { instance.easeTo({ center: pts[0], zoom: 15.5, duration: animate ? 600 : 0 }); return; }
    const bounds = new lib.LngLatBounds();
    pts.forEach(p => bounds.extend(p));
    instance.fitBounds(bounds, { padding: padding.current ?? { top: 80, bottom: 80, left: 60, right: 90 }, maxZoom: 16.5, duration: animate ? 800 : 0 });
  }, []);

  // Acompanhando: reenquadra quando alguém sai da área visível ou quando a moto chegou bem
  // mais perto (o mapa aproxima junto, até mostrar a rua do cliente).
  const lastFitGap = useRef<number | null>(null);
  const follow = useCallback(() => {
    const instance = map.current;
    if (!instance || !followingRef.current) return;
    // Usa para onde a moto está indo (não onde a animação está agora).
    const c = courierRef.current, d = destRef.current;
    const pts = [markers.current.destination, markers.current.store].filter(Boolean).map(m => m!.getLngLat());
    if (c) pts.push({ lng: c.lng, lat: c.lat } as (typeof pts)[number]);
    const b = instance.getBounds();
    const w = b.getEast() - b.getWest(), h = b.getNorth() - b.getSouth();
    const inside = pts.every(p => p.lng > b.getWest() + w * .14 && p.lng < b.getEast() - w * .14 && p.lat > b.getSouth() + h * .14 && p.lat < b.getNorth() - h * .14);
    const gap = c && d ? Math.hypot(c.lng - d.lng, c.lat - d.lat) : null;
    const closer = gap != null && lastFitGap.current != null && gap < lastFitGap.current * .55;
    if (!inside || closer) { lastFitGap.current = gap; frame(true); }
    else if (lastFitGap.current == null) lastFitGap.current = gap;
  }, [frame]);

  // Marcadores e enquadramento.
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    let cancelled = false;
    (async () => {
      const { lib } = await loadMapEngine();
      if (cancelled) return;
      const entries = { courier, destination, store } as const;
      for (const kind of ["store", "destination", "courier"] as const) {
        const p = entries[kind];
        const existing = markers.current[kind];
        if (!p) { existing?.remove(); delete markers.current[kind]; if (kind === "courier") drawProgress(null); continue; }
        if (existing) {
          if (kind === "courier") {
            const at = existing.getLngLat();
            // Encaixa o GPS na rua da rota e faz a moto andar pela rua até a nova posição.
            const trip = travelPath(routeRef.current?.points ?? fallbackRef.current ?? null, [at.lng, at.lat], [p.lng, p.lat]);
            let last = 0;
            moveMoto(existing, existing.getElement(), { lng: trip.end[0], lat: trip.end[1] }, {
              path: trip.path,
              onFrame: q => { const t = performance.now(); if (t - last > 120) { last = t; drawProgress(q); } },
            });
          }
          else existing.setLngLat([p.lng, p.lat]);
        }
        else {
          const label = kind === "courier" ? "Entregador" : kind === "destination" ? "Destino" : "Estabelecimento";
          const el = markerElement(kind, label, logo);
          // Antes do primeiro movimento, a moto aponta para o destino.
          if (kind === "courier" && destination) el.style.setProperty("--heading", `${headingDeg(p, destination)}deg`);
          if (kind === "courier") el.classList.toggle("stale", staleRef.current);
          markers.current[kind] = new lib.Marker({ element: el, anchor: kind === "courier" ? "center" : "bottom" }).setLngLat([p.lng, p.lat]).addTo(instance);
          if (kind === "courier") drawProgress([p.lng, p.lat]);
        }
      }
      const key = [courier ? "c" : "", destination ? "d" : "", store ? "s" : ""].join("");
      if (key && key !== fitted.current) {
        fitted.current = key;
        lastFitGap.current = null;
        frame(true);
      } else follow();
    })();
    return () => { cancelled = true; };
  }, [ready, courier, destination, store, drawProgress, frame, follow]);

  // Moto cinza quando o GPS parou de mandar posição.
  useEffect(() => { markers.current.courier?.getElement().classList.toggle("stale", stale); }, [stale, courier]);

  // Rota e previsão de chegada: pede ao servidor na primeira vez, quando o entregador sai da rota,
  // quando o destino muda e a cada 2 min (trânsito). Na demonstração, a cada passo do trajeto.
  const lastFetch = useRef({ at: 0, dest: "", inFlight: false });
  const canRoute = Boolean(courier && destination && (routeToken || demoStep != null));
  useEffect(() => {
    if (!canRoute) { setRoute(null); setLive(null); return; }
    const destKey = `${destination!.lat.toFixed(5)},${destination!.lng.toFixed(5)}:${routeToken || "demo"}`;
    const f = lastFetch.current, t = Date.now(), r = routeRef.current;
    // Sem rota ainda (serviço fora do ar ou sem chave): tenta de novo só a cada 30 s.
    let need = f.dest !== destKey || (!routeToken && demoStep != null) || (!r && t - f.at > 30000);
    if (!need && r && courier) {
      const pr = project(r.points, [courier.lng, courier.lat], r.cum);
      const off = !pr || pr.off > OFF_ROUTE_M;
      need = (off && t - f.at > REROUTE_MIN_MS) || t - f.at > ROUTE_REFRESH_MS;
    }
    if (!need || f.inFlight) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      f.inFlight = true; f.at = Date.now(); f.dest = destKey;
      try {
        const body = routeToken ? { orderToken: routeToken } : { demoStep };
        const res = await fetch("/api/maps/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok) { if (!cancelled && !routeRef.current) setRoute(null); return; }
        const data = await res.json();
        if (!cancelled && Array.isArray(data.points) && data.points.length >= 2) {
          const points = data.points as LngLat[], cum = cumulative(points);
          setRoute({ minutes: data.minutes, distanceKm: data.distanceKm, points, cum, total: cum[cum.length - 1] });
          liveAt.current = 0;
        }
      } catch { /* sem rota: o mapa continua com os marcadores */ }
      finally { f.inFlight = false; }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [canRoute, courier, destination, routeToken, demoStep]);

  // Rota nova (ou de reserva) desenhada a partir de onde a moto está agora.
  useEffect(() => {
    if (!styleReady) return;
    const m = markers.current.courier, c = m?.getLngLat();
    liveAt.current = 0;
    // Rota chegou depois da moto: encaixa a moto na rua se o GPS estiver a poucos metros dela.
    const line = route?.points ?? fallbackLine;
    const pr = c && line && line.length >= 2 ? project(line, [c.lng, c.lat], route?.cum) : null;
    if (m && pr && pr.off <= 35) { m.setLngLat(pr.point); drawProgress(pr.point); }
    else drawProgress(c ? [c.lng, c.lat] : null);
    // Previsão já descontando o trecho percorrido, sem esperar a moto se mexer.
    const target = courierRef.current;
    const at = route && target ? project(route.points, [target.lng, target.lat], route.cum) : null;
    setLive(route && at ? remainingEta(route.minutes, route.total, route.total - at.along + at.off) : null);
  }, [route, fallbackLine, styleReady, drawProgress]);

  const eta = route ? (live ?? { minutes: route.minutes, km: route.distanceKm }) : null;
  useEffect(() => { routeCallback.current?.(eta ? { minutes: eta.minutes, distanceKm: eta.km } : null); }, [eta?.minutes, eta?.km]);

  const recenter = () => { setFollowing(true); lastFitGap.current = null; frame(true); };
  const staleText = gpsAge < 90000 ? `${Math.round(gpsAge / 1000)} s` : `${Math.round(gpsAge / 60000)} min`;

  return <div className={"pt-map" + (className ? " " + className : "")} style={height ? { height } : undefined}>
    <div ref={box} className="pt-map-canvas" />
    {hasPoint && !noWebgl && <img className="pt-map-brand" src="/brand/pitou-logo-horizontal.svg" alt="" aria-hidden="true" />}
    {!hasPoint && <div className="pt-map-empty">{emptyText || "Aguardando localização"}</div>}
    {hasPoint && noWebgl && <div className="pt-map-empty">Este navegador não consegue mostrar o mapa. A previsão e o status da entrega continuam atualizando.</div>}
    {(eta || chips || stale) && <div className="pt-map-overlay" aria-live="polite">
      {chips}
      {eta && !stale && <span className="pt-map-chip">{eta.minutes < 1 ? "Chegando agora" : `Chega em ~${eta.minutes} min`}</span>}
      {eta && !stale && eta.km >= .1 && <span className="pt-map-chip">{eta.km.toLocaleString("pt-BR")} km</span>}
      {stale && <span className="pt-map-chip pt-map-chip-warn">Sem sinal do GPS há {staleText}</span>}
    </div>}
    {hasPoint && !noWebgl && !following && <button type="button" className="pt-map-recenter" onClick={recenter}>
      <LocateFixed size={16} aria-hidden="true" /> Centralizar
    </button>}
  </div>;
}
