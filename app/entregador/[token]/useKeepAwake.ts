"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Mantém a tela do celular acesa enquanto `active` for verdadeiro.
 *
 * 1. Screen Wake Lock API (Chrome/Android, Safari 16.4+, Firefox 126+).
 * 2. Sem ela, toca em loop um vídeo mudo e minúsculo, que impede o descanso de tela
 *    na maioria dos navegadores (mesma técnica do NoSleep.js).
 *
 * O navegador solta a trava sempre que a aba sai da tela, então ela é pedida de novo
 * quando o entregador volta ao Pitou.
 *
 * Retorna "lock" (trava oficial), "video" (fallback), "none" (não foi possível) ou "off".
 */
export type KeepAwakeMode = "off" | "lock" | "video" | "none";

type Sentinel = EventTarget & { released: boolean; release: () => Promise<void> };
type WakeNav = Navigator & { wakeLock?: { request: (t: "screen") => Promise<Sentinel> } };

export function useKeepAwake(active: boolean): KeepAwakeMode {
  const [mode, setMode] = useState<KeepAwakeMode>("off");
  const sentinel = useRef<Sentinel | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!active) { setMode("off"); return; }
    let cancelled = false;

    async function playVideo(): Promise<boolean> {
      if (!video.current) {
        const v = document.createElement("video");
        v.src = "/keep-awake.mp4";
        v.muted = true; v.loop = true; v.playsInline = true;
        v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.setAttribute("aria-hidden", "true");
        // Fica no documento (alguns navegadores ignoram vídeo fora dele), mas invisível.
        Object.assign(v.style, { position: "fixed", width: "1px", height: "1px", opacity: "0.01", pointerEvents: "none", left: "0", bottom: "0" });
        document.body.appendChild(v);
        video.current = v;
      }
      try { await video.current.play(); return true; } catch { return false; }
    }

    async function acquire() {
      if (cancelled || document.visibilityState !== "visible") return;
      const nav = navigator as WakeNav;
      if (nav.wakeLock) {
        if (sentinel.current && !sentinel.current.released) { setMode("lock"); return; }
        try {
          const s = await nav.wakeLock.request("screen");
          if (cancelled) { s.release().catch(() => {}); return; }
          sentinel.current = s;
          s.addEventListener("release", () => { if (sentinel.current === s) sentinel.current = null; });
          setMode("lock");
          return;
        } catch { /* bloqueado (modo economia, iframe, PWA antigo do iOS): tenta o vídeo */ }
      }
      const ok = await playVideo();
      if (!cancelled) setMode(ok ? "video" : "none");
    }

    acquire();
    const onVisible = () => { if (document.visibilityState === "visible") acquire(); };
    document.addEventListener("visibilitychange", onVisible);
    // Alguns navegadores só liberam o vídeo depois de um toque na tela.
    const onTouch = () => { if (!cancelled && (!sentinel.current || sentinel.current.released)) acquire(); };
    document.addEventListener("click", onTouch);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("click", onTouch);
      sentinel.current?.release().catch(() => {});
      sentinel.current = null;
      if (video.current) { video.current.pause(); video.current.remove(); video.current = null; }
    };
  }, [active]);

  return mode;
}
