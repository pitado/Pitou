"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map-markers.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { loadMapEngine, webglAvailable } from "./maplibre";
import { collapseAttribution, motoSvg, moveMoto, storeSvg } from "./mapMarkers";
import { paintPitou } from "./LiveMap";

type Point = { lat: number; lng: number };
export type FleetCourier = { id: string; name: string; point: Point; state: "route" | "free" | "stale"; detail?: string };
export type FleetStop = { id: string; label: string; point: Point; late?: boolean };
type Props = { couriers: FleetCourier[]; stops?: FleetStop[]; store?: Point | null; height?: number; emptyText?: string; onSelect?: (id: string) => void; logo?: string | null };


/** Mapa da operação: todos os entregadores com posição recente, os destinos em andamento e a loja. */
export default function FleetMap({ couriers, stops = [], store, height, emptyText, onSelect, logo }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LibreMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef("");
  const [ready, setReady] = useState(false);
  const [noWebgl, setNoWebgl] = useState(false);
  // Depois que a pessoa mexe no mapa, ele não se reenquadra sozinho quando chega alguém novo.
  const touched = useRef(false);
  const hasPoint = couriers.length > 0 || stops.length > 0 || Boolean(store);
  const first = useRef<Point | null>(null);
  first.current = couriers[0]?.point || stops[0]?.point || store || null;
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    if (!hasPoint || map.current || !box.current) return;
    if (!webglAvailable()) { setNoWebgl(true); return; }
    let cancelled = false;
    (async () => {
      const { lib, style } = await loadMapEngine();
      if (cancelled || !box.current || !first.current) return;
      let instance: LibreMap;
      try {
        instance = new lib.Map({
          container: box.current, style,
          center: [first.current.lng, first.current.lat], zoom: 13, attributionControl: false,
        });
      } catch { setNoWebgl(true); return; }
      const byUser = (e: { originalEvent?: unknown }) => { if (e.originalEvent) touched.current = true; };
      instance.on("dragstart", byUser);
      instance.on("zoomstart", byUser);
      instance.addControl(new lib.AttributionControl({ compact: true }), "bottom-left");
      instance.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
      instance.dragRotate.disable();
      instance.touchZoomRotate.disableRotation();
      instance.on("load", () => { paintPitou(instance); if (box.current) collapseAttribution(box.current); });
      map.current = instance;
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [hasPoint]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    let cancelled = false;
    (async () => {
      const { lib } = await loadMapEngine();
      if (cancelled) return;
      const wanted = new Map<string, { point: Point; make: () => HTMLElement; update: (el: HTMLElement) => void }>();
      if (store) wanted.set("store", {
        point: store,
        make: () => { const el = document.createElement("div"); el.className = "pt-store-marker"; el.setAttribute("role", "img"); el.setAttribute("aria-label", "Estabelecimento");
          el.innerHTML = storeSvg(logo); return el; },
        update: () => {},
      });
      for (const s of stops) wanted.set("s:" + s.id, {
        point: s.point,
        make: () => { const el = document.createElement("div"); el.innerHTML = "<i></i>"; return el; },
        update: el => { el.className = "pt-marker pt-marker-destination pt-fleet-stop" + (s.late ? " late" : ""); el.title = s.label; el.setAttribute("aria-label", "Destino: " + s.label); },
      });
      for (const c of couriers) wanted.set("c:" + c.id, {
        point: c.point,
        make: () => { const el = document.createElement("button"); el.type = "button"; el.addEventListener("click", () => select.current?.(c.id)); return el; },
        update: el => {
          const tone = c.state === "free" ? "#7FD3FF" : c.state === "stale" ? "#9AA3B5" : "var(--lime, #C3EA5C)";
          const key = c.state + "|" + c.name + "|" + (logo || "");
          if (el.dataset.key !== key) { el.dataset.key = key; el.className = "pt-fleet-moto " + c.state; el.innerHTML = `<div class="pt-moto-rot">${motoSvg(tone, logo)}</div><span>${c.name.replace(/[<>&]/g, "")}</span>`; } el.title = c.detail ? `${c.name}: ${c.detail}` : c.name; el.setAttribute("aria-label", el.title); },
      });
      for (const [key, m] of markers.current) if (!wanted.has(key)) { m.remove(); markers.current.delete(key); }
      for (const [key, w] of wanted) {
        let m = markers.current.get(key);
        if (!m) { m = new lib.Marker({ element: w.make(), anchor: key === "store" ? "bottom" : "center" }).setLngLat([w.point.lng, w.point.lat]).addTo(instance); markers.current.set(key, m); }
        else if (key.startsWith("c:")) moveMoto(m, m.getElement(), w.point);
        else m.setLngLat([w.point.lng, w.point.lat]);
        w.update(m.getElement());
      }
      const key = [...wanted.keys()].sort().join("|");
      if (wanted.size && key !== fitted.current) {
        const firstFit = !fitted.current;
        fitted.current = key;
        if (touched.current && !firstFit) return;
        const pts = [...wanted.values()].map(w => w.point);
        if (pts.length === 1) instance.easeTo({ center: [pts[0].lng, pts[0].lat], zoom: 14 });
        else {
          const bounds = new lib.LngLatBounds();
          pts.forEach(p => bounds.extend([p.lng, p.lat]));
          instance.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 600 });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [ready, couriers, stops, store, logo]);

  return <div className="pt-map" style={height ? { height } : undefined}>
    <div ref={box} className="pt-map-canvas" />
    {hasPoint && <img className="pt-map-brand" src="/brand/pitou-logo-horizontal.svg" alt="" aria-hidden="true" />}
    {!hasPoint && <div className="pt-map-empty">{emptyText || "Nenhuma posição para mostrar ainda."}</div>}
    {hasPoint && noWebgl && <div className="pt-map-empty">Este navegador não consegue mostrar o mapa.</div>}
  </div>;
}
