"use client";

// Mapa real na página inicial: o mesmo mapa do app (MapLibre + OpenFreeMap, pintado no estilo
// Pitou), com a moto andando pela rota até o pino do cliente. Usa o mapa grátis para não gastar
// a cota do Mapbox com visitantes do site. Só carrega quando aparece na tela; antes disso (ou se o
// navegador não tiver WebGL) mostra o mapa ilustrado.

import { useEffect, useRef, useState } from "react";
import type { Map as LibreMap, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map-markers.css";
import CityMap from "./CityMap";
import { FREE_STYLE, loadMaplibre } from "./maplibre";
import { PIN_SVG, addRouteLayers, paintPitou } from "./LiveMap";
import { collapseAttribution, headingDeg, motoSvg } from "./mapMarkers";

// Trajeto da demonstração (Maringá), o mesmo da /demo.
const PATH: [number, number][] = [
  [-51.93566, -23.42690], [-51.93502, -23.42635], [-51.93420, -23.42575], [-51.93347, -23.42513],
  [-51.93272, -23.42458], [-51.93205, -23.42396], [-51.93125, -23.42340], [-51.93054, -23.42281],
  [-51.92980, -23.42218], [-51.92915, -23.42154], [-51.92850, -23.42083], [-51.92776, -23.42018],
];
const END = PATH[PATH.length - 1];
const ROUTE_BEARING = headingDeg({ lng: PATH[0][0], lat: PATH[0][1] }, { lng: END[0], lat: END[1] });

function pointAt(t: number): [number, number] {
  const f = Math.min(Math.max(t, 0), 1) * (PATH.length - 1), i = Math.min(Math.floor(f), PATH.length - 2), k = f - i;
  return [PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * k, PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * k];
}

function label(text: string, tone: "dark" | "lime") {
  const el = document.createElement("span");
  el.className = "pt-home-map-label" + (tone === "lime" ? " lime" : "");
  el.textContent = text;
  return el;
}

export default function HomeMap({ centerLabel = "Você", dotLabel, start = .83, end = .975 }: {
  centerLabel?: string; dotLabel: string; start?: number; end?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !box.current) return;
    let map: LibreMap | null = null, raf = 0, cancelled = false, onScreen = true;
    const io = typeof IntersectionObserver !== "undefined" && wrap.current
      ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }) : null;
    if (io && wrap.current) io.observe(wrap.current);
    (async () => {
      const lib = await loadMaplibre();
      if (cancelled || !box.current) return;
      try {
        map = new lib.Map({
          container: box.current, style: FREE_STYLE, interactive: false, attributionControl: false,
          // Mapa girado na direção da rota: a moto sobe pela tela até o pino.
          center: pointAt(.975), zoom: 16.4, pitch: 42, bearing: ROUTE_BEARING,
        });
      } catch { return; /* sem WebGL: fica o mapa ilustrado */ }
      map.addControl(new lib.AttributionControl({ compact: true }), "bottom-right");
      map.on("load", () => {
        if (!map || !box.current) return;
        paintPitou(map);
        collapseAttribution(box.current);
        map.addSource("home-route", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: PATH } } });
        addRouteLayers(map, "home-route", "#C3EA5C");
        const pin = document.createElement("div");
        pin.className = "pt-marker-pin"; pin.innerHTML = PIN_SVG;
        new lib.Marker({ element: pin, anchor: "bottom" }).setLngLat(END).addTo(map);
        new lib.Marker({ element: label(centerLabel, "dark"), anchor: "bottom", offset: [0, -44] }).setLngLat(END).addTo(map);
        const moto = document.createElement("div");
        moto.className = "pt-moto-marker";
        moto.innerHTML = `<span class="pt-marker-halo"></span><div class="pt-moto-rot">${motoSvg()}</div>`;
        // A rotação da moto é em relação à tela: desconta a rotação do mapa.
        moto.style.setProperty("--heading", `${headingDeg({ lng: PATH[0][0], lat: PATH[0][1] }, { lng: END[0], lat: END[1] }) - map.getBearing()}deg`);
        const motoMarker: Marker = new lib.Marker({ element: moto, anchor: "center" }).setLngLat(pointAt(start)).addTo(map);
        const tag = new lib.Marker({ element: label(dotLabel, "lime"), anchor: "top", offset: [0, 26] }).setLngLat(pointAt(start)).addTo(map);
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) { motoMarker.setLngLat(pointAt(end)); tag.setLngLat(pointAt(end)); }
        else {
          // Vai do início ao fim em 9 s, para um pouco perto do cliente e recomeça.
          const cycle = 11000, travel = 9000;
          const t0 = performance.now();
          const tick = (now: number) => {
            if (onScreen) {
              const ms = (now - t0) % cycle, k = Math.min(ms / travel, 1), e = 1 - (1 - k) * (1 - k);
              const p = pointAt(start + (end - start) * e);
              motoMarker.setLngLat(p); tag.setLngLat(p);
            }
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
        }
        setLoaded(true);
      });
    })();
    return () => { cancelled = true; cancelAnimationFrame(raf); io?.disconnect(); map?.remove(); };
  }, [visible, centerLabel, dotLabel, start, end]);

  return <div ref={wrap} className={"pt-home-map" + (loaded ? " is-loaded" : "")}>
    <div className="pt-home-map-fallback"><CityMap dotLabel={dotLabel} centerLabel={centerLabel} /></div>
    <div ref={box} className="pt-home-map-canvas" />
  </div>;
}
