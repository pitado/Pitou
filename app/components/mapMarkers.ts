"use client";

// Marcadores do Pitou para os mapas reais: a moto vista de cima (gira para onde está indo e
// desliza entre uma posição e outra, como nos apps de entrega), a loja com o "P" do Pitou e a
// marca d'água. Usados pelo LiveMap (cliente/entregador/painel) e pelo FleetMap (frota).

type Point = { lat: number; lng: number };
type MovableMarker = { getLngLat(): { lng: number; lat: number }; setLngLat(p: [number, number]): unknown };

const P_PATH = "M40 -184H440A184 184 0 0 1 440 184H276A92 92 0 0 0 184 276V360A92 92 0 0 1 0 360V276A276 276 0 0 1 276 0H440";

/** O "P" da logo, em traço contínuo, cabendo num quadrado de 24 de lado centrado em (cx, cy). */
export function pitouP(cx: number, cy: number, size: number, color: string) {
  const s = size / 640;
  return `<g transform="translate(${cx - 312 * s} ${cy - 134 * s}) scale(${s})"><path d="${P_PATH}" fill="none" stroke="${color}" stroke-width="100" stroke-linecap="round" stroke-linejoin="round"/><circle cx="440" r="66" fill="${color}"/></g>`;
}

/** Só aceita logo servida pelo próprio Pitou ou por https, já escapada para atributo. */
export function safeLogo(url?: string | null) {
  if (!url || !(url.startsWith("/") || url.startsWith("https://"))) return null;
  return url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

let clipSeq = 0;

/** Moto vista de cima, apontando para cima. `tone` é a cor do baú (limão em rota, azul livre, cinza sem sinal).
 *  Com `logo`, a logo do estabelecimento vai estampada no baú; sem ela, o "P" do Pitou. */
export function motoSvg(tone = "var(--lime, #C3EA5C)", logo?: string | null) {
  const src = safeLogo(logo), clip = "pt-moto-clip-" + (++clipSeq);
  return `<svg class="pt-moto" viewBox="-24 -30 48 60" aria-hidden="true">
    <ellipse cx="2" cy="3" rx="13" ry="25" fill="#000" opacity=".35"/>
    <rect x="-3.6" y="-27" width="7.2" height="12" rx="3.6" fill="#05070C"/>
    <rect x="-3.6" y="15" width="7.2" height="13" rx="3.6" fill="#05070C"/>
    <rect x="-6" y="-19" width="12" height="34" rx="6" fill="#262D3D" stroke="#05070C" stroke-width="2"/>
    <path d="M-12 -14 H12" stroke="#05070C" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M-11.5 -14 H-8 M8 -14 H11.5" stroke="#6E7890" stroke-width="2.6" stroke-linecap="round"/>
    <circle cy="-24" r="2" fill="#FFF6C8"/>
    <ellipse cy="-3" rx="8" ry="6.5" fill="#1B2130" stroke="#05070C" stroke-width="2"/>
    <circle cy="-6" r="6.2" fill="${tone}" stroke="#05070C" stroke-width="2"/>
    <path d="M-3.6 -9 A4.6 4.6 0 0 1 3.6 -9" fill="none" stroke="#05070C" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="-10" y="6" width="20" height="17" rx="4" fill="${tone}" stroke="#05070C" stroke-width="2.2"/>
    ${src ? `<clipPath id="${clip}"><rect x="-7" y="8.5" width="14" height="12" rx="2.5"/></clipPath><rect x="-7" y="8.5" width="14" height="12" rx="2.5" fill="#fff"/><image href="${src}" x="-7" y="8.5" width="14" height="12" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"/>` : pitouP(0, 14.5, 12, "#05070C")}
  </svg>`;
}

/** Loja/estabelecimento: a logo dele, ou o "P" do Pitou se ainda não tiver logo. */
export function storeSvg(logo?: string | null) {
  const src = safeLogo(logo), clip = "pt-store-clip-" + (++clipSeq);
  return `<svg class="pt-store" viewBox="0 0 44 52" aria-hidden="true">
    <ellipse cx="22" cy="49" rx="9" ry="3" fill="#000" opacity=".45"/>
    <path d="M22 48 L15 38 H29 Z" fill="#05070C"/>
    <rect x="3" y="3" width="38" height="38" rx="13" fill="${src ? "#fff" : "#05070C"}" stroke="var(--lime, #C3EA5C)" stroke-width="2.5"/>
    ${src ? `<clipPath id="${clip}"><rect x="5.5" y="5.5" width="33" height="33" rx="11"/></clipPath><image href="${src}" x="5.5" y="5.5" width="33" height="33" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clip})"/>` : pitouP(22, 22, 22, "var(--lime, #C3EA5C)")}
  </svg>`;
}

/** Direção em graus (0 = norte) de `a` para `b`. */
export function headingDeg(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

export function metersBetween(a: Point, b: Point) {
  const rad = Math.PI / 180, R = 6371000;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const running = new WeakMap<object, number>();
const lastMove = new WeakMap<object, number>();

/** Desliza o marcador até o novo ponto e gira a moto para a direção do movimento.
 *  Com `path` (lng, lat), a moto anda pela rua em vez de cortar em linha reta pelos quarteirões.
 *  Sem `ms`, a animação dura o intervalo entre uma posição e outra (até 9 s), para a moto andar
 *  sem parar entre os envios do GPS, como nos apps de entrega. `onFrame` recebe a posição a cada quadro. */
export function moveMoto(marker: MovableMarker, el: HTMLElement, to: Point, opts: { ms?: number; path?: [number, number][]; onFrame?: (p: [number, number]) => void } = {}) {
  const from = marker.getLngLat();
  const start: [number, number] = [from.lng, from.lat];
  const path: [number, number][] = opts.path && opts.path.length >= 2 ? opts.path : [start, [to.lng, to.lat]];
  const segs = path.slice(1).map((p, i) => metersBetween({ lng: path[i][0], lat: path[i][1] }, { lng: p[0], lat: p[1] }));
  const total = segs.reduce((a, b) => a + b, 0);
  // Mesma posição de novo (a tela consultou antes do GPS mandar outra): nada a fazer.
  if (total < 0.5 && running.has(marker)) return;
  const now0 = performance.now();
  const gap = now0 - (lastMove.get(marker) ?? now0 - 1400);
  if (total >= 0.5) lastMove.set(marker, now0);
  const ms = opts.ms ?? Math.max(900, Math.min(9000, gap * .95));
  const prev = running.get(marker);
  if (prev) cancelAnimationFrame(prev);
  const end = path[path.length - 1];
  const heading = (i: number) => headingDeg({ lng: path[i][0], lat: path[i][1] }, { lng: path[i + 1][0], lat: path[i + 1][1] });
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (total < 0.5 || total > 3000 || reduce) {
    let last = segs.length - 1;
    while (last > 0 && segs[last] <= 1) last--;
    if (total > 3) el.style.setProperty("--heading", `${heading(last)}deg`);
    marker.setLngLat(end); opts.onFrame?.(end); return;
  }
  let shownSeg = -1;
  const step = (now: number) => {
    // Velocidade constante: anda como um veículo, sem acelerar e frear a cada posição do GPS.
    const t = Math.min(1, (now - now0) / ms);
    let d = t * total, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const k = segs[i] ? Math.min(1, d / segs[i]) : 1;
    const p: [number, number] = [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
    if (i !== shownSeg && segs[i] > 1) { shownSeg = i; el.style.setProperty("--heading", `${heading(i)}deg`); }
    marker.setLngLat(p);
    opts.onFrame?.(p);
    if (t < 1) running.set(marker, requestAnimationFrame(step)); else running.delete(marker);
  };
  running.set(marker, requestAnimationFrame(step));
}

/** Deixa a atribuição do mapa recolhida (só o "i"), sem a faixa branca aberta por cima do mapa. */
export function collapseAttribution(container: HTMLElement) {
  container.querySelectorAll(".maplibregl-compact-show, .mapboxgl-compact-show").forEach(n => {
    n.classList.remove("maplibregl-compact-show", "mapboxgl-compact-show");
    n.removeAttribute("open");
  });
}
