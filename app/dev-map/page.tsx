"use client";
// Página só para gerar prints (não vai para a main).
import "../app.css";
import FleetMap from "../components/FleetMap";
import { useEffect } from "react";
import { FREE_STYLE, loadMaplibre } from "../components/maplibre";
const P = (lng: number, lat: number) => ({ lng, lat });
function Probe() {
  useEffect(() => { (async () => {
    const lib = await loadMaplibre();
    const m = new lib.Map({ container: "probe", style: FREE_STYLE, center: [-51.9285, -23.4210], zoom: 15.5 });
    m.on("idle", () => { (window as unknown as { __roads: unknown }).__roads = m.queryRenderedFeatures().filter(f => f.layer.type === "line" && /highway|road|transport/.test(f.layer.id + (f.sourceLayer || ""))).map(f => ({ name: f.properties?.name || f.properties?.["name:latin"] || "", cls: f.properties?.class, geom: f.geometry })); });
  })(); }, []);
  return <div id="probe" style={{ width: 800, height: 800, position: "absolute", left: -2000, top: 0 }} />;
}
export default function Page() {
  return <main className="pt-narrow" style={{ background: "var(--bg, #0A0C12)", minHeight: "100vh" }}>
    <Probe />
    <h2 style={{ color: "#F3F5FA", margin: "8px 4px" }}>Na rua agora</h2>
    <div id="fleet"><FleetMap height={560} store={P(-51.925743, -23.423243)} couriers={[
      { id: "1", name: "Lucas", point: P(-51.92916, -23.422121), state: "route" },
      { id: "2", name: "Bia", point: P(-51.9372, -23.4232), state: "route" },
      { id: "3", name: "João", point: P(-51.9349, -23.4281), state: "free" },
    ]} stops={[{ id: "a", label: "Ana", point: P(-51.93086, -23.421969) }, { id: "b", label: "Carlos", point: P(-51.9395, -23.4205) }]} /></div>
  </main>;
}
