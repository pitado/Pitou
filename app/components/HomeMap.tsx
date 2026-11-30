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

// Trajeto por uma rua real de Maringá (geometria do OpenStreetMap), terminando na porta do cliente.
const PATH: [number, number][] = [
  [-51.925743, -23.423243], [-51.92754, -23.422618], [-51.928269, -23.422338], [-51.92916, -23.422121],
  [-51.9296, -23.422042], [-51.930136, -23.421978], [-51.93086, -23.421969],
];
const END = PATH[PATH.length - 1];

// Posição ao longo da rota pela distância percorrida (0 = início, 1 = porta do cliente).
const SEG = PATH.slice(1).map((p, i) => Math.hypot((p[0] - PATH[i][0]) * Math.cos(23.4 * Math.PI / 180), p[1] - PATH[i][1]));
const TOTAL = SEG.reduce((a, b) => a + b, 0);
function locate(t: number) {
  let d = Math.min(Math.max(t, 0), 1) * TOTAL, i = 0;
  while (i < SEG.length - 1 && d > SEG[i]) { d -= SEG[i]; i++; }
  const k = SEG[i] ? Math.min(d / SEG[i], 1) : 0;
  return { i, p: [PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * k, PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * k] as [number, number] };
}
const pointAt = (t: number) => locate(t).p;
const segHeading = (i: number) => headingDeg({ lng: PATH[i][0], lat: PATH[i][1] }, { lng: PATH[i + 1][0], lat: PATH[i + 1][1] });

function label(text: string, tone: "dark" | "lime") {
  const el = document.createElement("span");
  el.className = "pt-home-map-label" + (tone === "lime" ? " lime" : "");
  el.textContent = text;
  return el;
}

export default function HomeMap({ centerLabel = "Você", dotLabel, start = .12, end = .96 }: {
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
          // Norte para cima, como no app do cliente: a rota inteira cabe no quadro.
          center: pointAt(.5), zoom: 15, pitch: 35, bearing: 0,
        });
      } catch { return; /* sem WebGL: fica o mapa ilustrado */ }
      map.addControl(new lib.AttributionControl({ compact: true }), "bottom-right");
      // Enquadra o trecho que a moto percorre, seja qual for o tamanho do celular na tela.
      const bounds = new lib.LngLatBounds();
      for (let k = 0; k <= 20; k++) bounds.extend(pointAt(start + (1 - start) * k / 20));
      map.fitBounds(bounds, { padding: { top: 56, bottom: 34, left: 28, right: 28 }, pitch: 35, duration: 0, maxZoom: 17 });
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
        const bearing = map.getBearing();
        const place = (t: number) => {
          const { i, p } = locate(t);
          moto.style.setProperty("--heading", `${segHeading(i) - bearing}deg`);
          motoMarker.setLngLat(p); tag.setLngLat(p);
        };
        const motoMarker: Marker = new lib.Marker({ element: moto, anchor: "center" }).setLngLat(pointAt(start)).addTo(map);
        const tag = new lib.Marker({ element: label(dotLabel, "lime"), anchor: "top", offset: [0, 26] }).setLngLat(pointAt(start)).addTo(map);
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce) place(end);
        else {
          // Vai do início ao fim em 9 s, para um pouco perto do cliente e recomeça.
          const cycle = 11000, travel = 9000;
          const t0 = performance.now();
          const tick = (now: number) => {
            if (onScreen) {
              const ms = (now - t0) % cycle, k = Math.min(ms / travel, 1), e = 1 - (1 - k) * (1 - k);
              place(start + (end - start) * e);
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
    <div className="pt-home-map-fallback"><CityMap dotLabel={dotLabel} centerLabel={centerLabel} fill /></div>
    <div ref={box} className="pt-home-map-canvas" />
  </div>;
}
