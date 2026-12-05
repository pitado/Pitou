/**
 * Ponte com o app Android do Pitou (pasta android/). Dentro do app, a página ganha
 * `window.PitouAndroid`; no navegador comum, tudo aqui devolve null.
 */
export type NativeTracking = { running: boolean; token: string | null; sentAt: number; accuracy: number | null; error: string | null };
type Bridge = {
  version(): string;
  startTracking(token: string): boolean;
  stopTracking(): void;
  trackingStatus(): string;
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
