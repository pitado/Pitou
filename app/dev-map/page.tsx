"use client";
// Página só para gerar prints (não vai para a main).
import "../app.css";
import FleetMap from "../components/FleetMap";
const P = (lng: number, lat: number) => ({ lng, lat });
export default function Page() {
  return <main className="pt-narrow" style={{ background: "var(--bg, #0A0C12)", minHeight: "100vh" }}>
    <h2 style={{ color: "#F3F5FA", margin: "8px 4px" }}>Na rua agora</h2>
    <div id="fleet"><FleetMap height={560} store={P(-51.93566, -23.42690)} couriers={[
      { id: "1", name: "Lucas", point: P(-51.93054, -23.42281), state: "route" },
      { id: "2", name: "Bia", point: P(-51.9372, -23.4232), state: "route" },
      { id: "3", name: "João", point: P(-51.9349, -23.4281), state: "free" },
    ]} stops={[{ id: "a", label: "Ana", point: P(-51.92776, -23.42018) }, { id: "b", label: "Carlos", point: P(-51.9395, -23.4205) }]} /></div>
  </main>;
}
