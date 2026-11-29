// Mapa de chegada do Encontro. Usa o mapa ilustrado do Pitou (CityMap): o centro é o destino e o
// entregador vem pela rua até ele. A escala se ajusta à distância para ele ficar sempre no quadro.
import CityMap, { distanceText } from "./CityMap";

export { distanceText };

export default function Radar({ distance, centerLabel = "Você", dotLabel, bearing = 141 }: {
  distance: number | null; centerLabel?: string; dotLabel: string; bearing?: number;
}) {
  return <CityMap distance={distance} bearing={bearing} centerLabel={centerLabel} dotLabel={dotLabel} />;
}

/** Direção (graus a partir do norte) de `from` para `to`. */
export function bearingDeg(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const y = Math.sin((to.lng - from.lng) * rad) * Math.cos(to.lat * rad);
  const x = Math.cos(from.lat * rad) * Math.sin(to.lat * rad) - Math.sin(from.lat * rad) * Math.cos(to.lat * rad) * Math.cos((to.lng - from.lng) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
