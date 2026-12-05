"use client";

import type * as maplibregl from "maplibre-gl";

// O MapLibre 6 procura o arquivo do worker ao lado do próprio módulo, o que não existe depois do bundle do Next.
// Aqui o webpack copia o worker como arquivo estático e informamos a URL antes de criar o mapa.
let configured = false;
export async function loadMaplibre() {
  const lib = await import("maplibre-gl");
  if (!configured) {
    lib.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
    configured = true;
  }
  return lib;
}

// Mapa base: Mapbox quando o Worker tem MAPBOX_PUBLIC_TOKEN (token público pk., restrito ao domínio);
// senão, MapLibre com OpenFreeMap, grátis. As duas bibliotecas têm a mesma API para o que usamos
// (Map, Marker, LngLatBounds, controles, camadas), então o resto do código trata as duas iguais.
export const MAPBOX_STYLE = "mapbox://styles/mapbox/dark-v11";
export const FREE_STYLE = "https://tiles.openfreemap.org/styles/positron";

type Engine = { lib: typeof maplibregl; style: string; provider: "mapbox" | "openfreemap" };
let engine: Promise<Engine> | null = null;

async function publicToken(): Promise<string | null> {
  try {
    const res = await fetch("/api/maps/config", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.publicToken === "string" && data.publicToken.startsWith("pk.") ? data.publicToken : null;
  } catch { return null; }
}

// Confere o token antes de usar o Mapbox: se ele foi revogado, está restrito a outro domínio ou a
// cota acabou, o mapa cairia numa tela vazia. Aqui a resposta do estilo decide; em caso de falha,
// o app usa o mapa grátis. O navegador reaproveita essa resposta quando o Mapbox pede o estilo.
async function mapboxReachable(token: string) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`https://api.mapbox.com/styles/v1/${MAPBOX_STYLE.replace("mapbox://styles/", "")}?access_token=${encodeURIComponent(token)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    return res.ok;
  } catch { return false; }
}

/** O navegador consegue desenhar mapas (WebGL)? Sem isso, mostramos um aviso no lugar do mapa. */
export function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

export function loadMapEngine(): Promise<Engine> {
  if (!engine) engine = (async () => {
    const token = await publicToken();
    if (token && await mapboxReachable(token)) {
      try {
        const mod = await import("mapbox-gl");
        const lib = (mod.default || mod) as unknown as typeof maplibregl & { accessToken: string };
        lib.accessToken = token;
        return { lib, style: MAPBOX_STYLE, provider: "mapbox" as const };
      } catch { /* sem Mapbox: cai no mapa grátis */ }
    }
    return { lib: await loadMaplibre(), style: FREE_STYLE, provider: "openfreemap" as const };
  })();
  return engine;
}
