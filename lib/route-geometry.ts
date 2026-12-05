// Geometria de rota usada pelos mapas ao vivo: medir a rota, achar onde o entregador está nela
// (encaixar o GPS na rua), cortar o trecho já percorrido e andar pela rua entre duas posições.
// Funções puras, sem dependência do mapa, para poder testar em Node.

export type LngLat = [number, number];

const RAD = Math.PI / 180;
const R = 6371000;

/** Distância em metros entre dois pontos (lng, lat). */
export function meters(a: LngLat, b: LngLat) {
  const dLat = (b[1] - a[1]) * RAD, dLng = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Direção em graus (0 = norte, 90 = leste) de `a` para `b`. */
export function bearing(a: LngLat, b: LngLat) {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Distância acumulada até cada vértice da linha. O último valor é o comprimento total. */
export function cumulative(line: LngLat[]) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + meters(line[i - 1], line[i]));
  return out;
}

export type Projection = {
  /** Ponto da rota mais perto do GPS. */
  point: LngLat;
  /** Metros percorridos na rota até esse ponto. */
  along: number;
  /** Quanto o GPS está fora da rota, em metros. */
  off: number;
  /** Índice do segmento (entre line[i] e line[i+1]). */
  index: number;
};

/** Projeta um ponto na linha. Em trechos curtos (poucos km) a projeção plana local é precisa. */
export function project(line: LngLat[], p: LngLat, cum = cumulative(line)): Projection | null {
  if (line.length < 2) return null;
  const kx = Math.cos(p[1] * RAD) * R * RAD, ky = R * RAD;
  let best: Projection | null = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky;
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const qx = ax + dx * t, qy = ay + dy * t;
    const off = Math.hypot(qx, qy);
    if (!best || off < best.off) {
      best = { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], along: cum[i] + (cum[i + 1] - cum[i]) * t, off, index: i };
    }
  }
  return best;
}

/** Ponto e direção da rua a `d` metros do começo da linha. */
export function pointAt(line: LngLat[], d: number, cum = cumulative(line)): { point: LngLat; heading: number } {
  const total = cum[cum.length - 1];
  const dist = Math.max(0, Math.min(total, d));
  let i = 0;
  while (i < line.length - 2 && cum[i + 1] < dist) i++;
  const seg = cum[i + 1] - cum[i];
  const t = seg ? (dist - cum[i]) / seg : 0;
  const a = line[i], b = line[i + 1];
  return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], heading: bearing(a, b) };
}

/** Trecho da linha entre `from` e `to` metros (from < to). */
export function slice(line: LngLat[], from: number, to: number, cum = cumulative(line)): LngLat[] {
  const total = cum[cum.length - 1];
  const a = Math.max(0, Math.min(total, from)), b = Math.max(a, Math.min(total, to));
  const out: LngLat[] = [pointAt(line, a, cum).point];
  for (let i = 1; i < line.length - 1; i++) if (cum[i] > a && cum[i] < b) out.push(line[i]);
  out.push(pointAt(line, b, cum).point);
  return out;
}

/** Caminho para a moto andar de `from` até `to`: pela rua quando os dois estão na rota e
 *  o entregador andou para frente; senão, em linha reta. Também devolve o ponto final encaixado. */
export function travelPath(line: LngLat[] | null, from: LngLat, to: LngLat, snapMeters = 35): { path: LngLat[]; end: LngLat; onRoute: boolean } {
  if (!line || line.length < 2) return { path: [from, to], end: to, onRoute: false };
  const cum = cumulative(line);
  const pt = project(line, to, cum);
  if (!pt || pt.off > snapMeters) return { path: [from, to], end: to, onRoute: false };
  const pf = project(line, from, cum);
  // Indo para frente pela rota (com tolerância para o GPS que volta uns metros).
  if (pf && pf.off <= snapMeters && pt.along >= pf.along - 15 && pt.along - pf.along < 2500) {
    if (pt.along <= pf.along) return { path: [from, pt.point], end: pt.point, onRoute: true };
    const road = slice(line, pf.along, pt.along, cum);
    return { path: [from, ...road.slice(1)], end: pt.point, onRoute: true };
  }
  return { path: [from, pt.point], end: pt.point, onRoute: true };
}

/** Previsão ao vivo: a previsão do servidor proporcional ao que ainda falta da rota. */
export function remainingEta(totalMinutes: number, totalMeters: number, remainingMeters: number) {
  if (!(totalMeters > 0)) return { minutes: totalMinutes, km: 0 };
  const share = Math.max(0, Math.min(1, remainingMeters / totalMeters));
  return { minutes: Math.max(remainingMeters < 60 ? 0 : 1, Math.round(totalMinutes * share)), km: Math.round(remainingMeters / 100) / 10 };
}
