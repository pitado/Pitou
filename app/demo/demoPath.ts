// Trajeto de exemplo da demonstração: todos os pedidos simulados andam por ele, de ponta a ponta.
// As coordenadas batem com as de app/api/maps/route/route.ts (demoStep), que pede a rota por ruas.

export type DemoStatus = "preparing" | "on_route" | "arrived" | "delivered";
export type Coordinate = [number, number]; // [lng, lat]
export type Point = { lat: number; lng: number };

export const DEMO_PATH: Coordinate[] = [
  [-51.93566, -23.42690], [-51.93502, -23.42635],
  [-51.93420, -23.42575], [-51.93347, -23.42513],
  [-51.93272, -23.42458], [-51.93205, -23.42396],
  [-51.93125, -23.42340], [-51.93054, -23.42281],
  [-51.92980, -23.42218], [-51.92915, -23.42154],
  [-51.92850, -23.42083], [-51.92776, -23.42018],
];
export const LAST_STEP = DEMO_PATH.length - 1;

const toPoint = ([lng, lat]: Coordinate): Point => ({ lat, lng });

export const DESTINATION_POINT = toPoint(DEMO_PATH[LAST_STEP]);
/** A loja fica ao lado do início do trajeto, de onde o entregador sai. */
export const STORE_POINT: Point = { lat: DEMO_PATH[0][1] + 0.0003, lng: DEMO_PATH[0][0] - 0.0003 };
/** Onde um entregador parado, sem pedido em rota, aparece no mapa da operação. */
export const WAITING_POINT: Point = { lat: STORE_POINT.lat - 0.00045, lng: STORE_POINT.lng + 0.0006 };

/** Ponto a poucos metros do destino: a moto "chega" sem ficar em cima do pino. */
const NEAR_DESTINATION: Point = (() => {
  const [fromLng, fromLat] = DEMO_PATH[LAST_STEP - 1];
  const [toLng, toLat] = DEMO_PATH[LAST_STEP];
  return { lat: fromLat + (toLat - fromLat) * .88, lng: fromLng + (toLng - fromLng) * .88 };
})();

/** Posição do entregador em cada etapa. Sem entregador na rua (preparo e entrega concluída), não há ponto. */
export function courierPoint(status: DemoStatus, step: number): Point | null {
  if (status === "preparing" || status === "delivered") return null;
  if (status === "arrived" || step >= LAST_STEP) return NEAR_DESTINATION;
  return toPoint(DEMO_PATH[Math.max(0, step)]);
}

/** Trecho que falta percorrer, do ponto atual até o destino. */
export function remainingLine(step: number): Coordinate[] {
  return DEMO_PATH.slice(Math.max(0, Math.min(step, LAST_STEP - 1)));
}
