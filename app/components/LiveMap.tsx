"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GeoJSONSource, Map as LibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map-markers.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { loadMapEngine } from "./maplibre";
import { collapseAttribution, headingDeg, motoSvg, moveMoto, storeSvg } from "./mapMarkers";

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
};
type Route = { minutes: number; distanceKm: number; points: [number, number][] };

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

/** Camadas da rota no estilo Pitou: brilho limão, contorno escuro, linha limão e pontos. */
export function addRouteLayers(map: LibreMap, sourceId: string, lime: string) {
  const round = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer({ id: sourceId + "-glow", type: "line", source: sourceId, paint: { "line-color": lime, "line-width": 18, "line-blur": 12, "line-opacity": .5 }, layout: round });
  map.addLayer({ id: sourceId + "-casing", type: "line", source: sourceId, paint: { "line-color": "#05070C", "line-width": 12, "line-opacity": .8 }, layout: round });
  map.addLayer({ id: sourceId, type: "line", source: sourceId, paint: { "line-color": lime, "line-width": 7 }, layout: round });
  map.addLayer({ id: sourceId + "-dots", type: "line", source: sourceId, paint: { "line-color": "#0B1208", "line-width": 2.5, "line-opacity": .4, "line-dasharray": [0, 4] }, layout: round });
}

export default function LiveMap({ courier, destination, store, routeToken, emptyText, height, logo, demoStep, fallbackLine, cooperative, fitPadding, chips, className, onRoute }: Props) {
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
  const [route, setRoute] = useState<Route | null>(null);
  const hasPoint = Boolean(courier || destination || store);
  const firstPoint = useRef<Point | null>(null);
  firstPoint.current = courier || destination || store || null;

  useEffect(() => {
    if (!hasPoint || map.current || !box.current) return;
    let cancelled = false;
    (async () => {
      const { lib, style } = await loadMapEngine();
      if (cancelled || !box.current || !firstPoint.current) return;
      const center = firstPoint.current;
      const instance = new lib.Map({
        container: box.current,
        style,
        center: [center.lng, center.lat],
        zoom: 14,
        pitch: 35,
        maxPitch: 60,
        attributionControl: false,
        ...(cooperative ? { cooperativeGestures: true, locale: cooperativeText } : {}),
      });
      instance.addControl(new lib.AttributionControl({ compact: true }), "bottom-left");
      instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
      // Norte sempre para cima: a moto gira, o mapa não.
      instance.dragRotate.disable();
      instance.touchZoomRotate.disableRotation();
      instance.on("load", () => {
        if (box.current) collapseAttribution(box.current);
        paintPitou(instance);
        instance.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        addRouteLayers(instance, "route", (box.current && getComputedStyle(box.current).getPropertyValue("--lime").trim()) || "#C3EA5C");
        setStyleReady(true);
      });
      map.current = instance;
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [hasPoint]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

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
        if (!p) { existing?.remove(); delete markers.current[kind]; continue; }
        if (existing) {
          if (kind === "courier") moveMoto(existing, existing.getElement(), p);
          else existing.setLngLat([p.lng, p.lat]);
        }
        else {
          const label = kind === "courier" ? "Entregador" : kind === "destination" ? "Destino" : "Estabelecimento";
          const el = markerElement(kind, label, logo);
          // Antes do primeiro movimento, a moto aponta para o destino.
          if (kind === "courier" && destination) el.style.setProperty("--heading", `${headingDeg(p, destination)}deg`);
          markers.current[kind] = new lib.Marker({ element: el, anchor: kind === "courier" ? "center" : "bottom" }).setLngLat([p.lng, p.lat]).addTo(instance);
        }
      }
      const pts = [courier, destination, store].filter(Boolean) as Point[];
      const key = [courier ? "c" : "", destination ? "d" : "", store ? "s" : ""].join("");
      if (pts.length && key !== fitted.current) {
        fitted.current = key;
        if (pts.length === 1) instance.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 15.5 });
        else {
          const bounds = new lib.LngLatBounds();
          pts.forEach(p => bounds.extend([p.lng, p.lat]));
          instance.fitBounds(bounds, { padding: padding.current ?? { top: 80, bottom: 80, left: 60, right: 90 }, maxZoom: 16, duration: 600 });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [ready, courier, destination, store]);

  // Rota e previsão de chegada (no máximo uma consulta por minuto).
  const routeKey = routeToken && courier && destination ? `${routeToken}:${courier.lat.toFixed(3)}:${courier.lng.toFixed(3)}`
    : !routeToken && demoStep != null && courier && destination ? `demo:${demoStep}` : "";
  useEffect(() => {
    if (!routeKey) { setRoute(null); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const body = routeToken ? { orderToken: routeToken } : { demoStep };
        const res = await fetch("/api/maps/route", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok) { if (!cancelled) setRoute(null); return; }
        const data = await res.json();
        if (!cancelled && Array.isArray(data.points)) setRoute({ minutes: data.minutes, distanceKm: data.distanceKm, points: data.points });
      } catch { /* sem rota: o mapa continua com os marcadores */ }
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [routeKey, routeToken, demoStep]);

  useEffect(() => { routeCallback.current?.(route ? { minutes: route.minutes, distanceKm: route.distanceKm } : null); }, [route]);

  // Rota por ruas quando o servidor devolve; senão, a rota de reserva (demonstração).
  const line = route?.points ?? fallbackLine ?? null;
  useEffect(() => {
    const source = map.current?.getSource("route") as GeoJSONSource | undefined;
    if (!styleReady || !source) return;
    source.setData(line ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } } : { type: "FeatureCollection", features: [] });
  }, [line, styleReady]);

  return <div className={"pt-map" + (className ? " " + className : "")} style={height ? { height } : undefined}>
    <div ref={box} className="pt-map-canvas" />
    {hasPoint && <img className="pt-map-brand" src="/brand/pitou-logo-horizontal.svg" alt="" aria-hidden="true" />}
    {!hasPoint && <div className="pt-map-empty">{emptyText || "Aguardando localização"}</div>}
    {(route || chips) && <div className="pt-map-overlay">
      {chips}
      {route && <span className="pt-map-chip">Chega em ~{route.minutes} min</span>}
      {route && <span className="pt-map-chip">{route.distanceKm.toLocaleString("pt-BR")} km</span>}
    </div>}
  </div>;
}
