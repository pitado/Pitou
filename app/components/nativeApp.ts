import { useSyncExternalStore } from "react";
/**
 * Ponte com o app Android do Pitou (pasta android/). Dentro do app, a página ganha
 * `window.PitouAndroid`; no navegador comum, tudo aqui devolve null.
 */
export type NativeTracking = { running: boolean; token: string | null; sentAt: number; accuracy: number | null; error: string | null; latitude?: number | null; longitude?: number | null };
type Bridge = {
  version(): string;
  startTracking(token: string): boolean;
  stopTracking(): void;
  trackingStatus(): string;
  readClipboard?(): string;
  startOrderAlerts?(): void;
  stopOrderAlerts?(): void;
  orderAlertsOn?(): boolean;
};

export function nativeApp(): Bridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { PitouAndroid?: Bridge }).PitouAndroid;
  return bridge && typeof bridge.startTracking === "function" ? bridge : null;
}

export function nativeTracking(): NativeTracking | null {
  const bridge = nativeApp();
  if (!bridge) return null;
  try { return JSON.parse(bridge.trackingStatus()) as NativeTracking; } catch { return null; }
}

/** No app Android, lê a área de transferência pelo próprio app (o WebView bloqueia navigator.clipboard.readText). */
export async function readClipboardText(): Promise<string> {
  const bridge = nativeApp();
  if (bridge?.readClipboard) return bridge.readClipboard();
  return navigator.clipboard.readText();
}

const noop = () => () => {};
/** Verdadeiro dentro do app Android (depois da hidratação; no servidor é sempre falso). */
export function useInApp(): boolean {
  return useSyncExternalStore(noop, () => /PitouAndroid/.test(navigator.userAgent), () => false);
}
