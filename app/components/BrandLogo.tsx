"use client";

import PitouLogo from "./PitouLogo";

/** Logo do estabelecimento quando ele enviou uma; senão o "P" do Pitou. */
export default function BrandLogo({ logo, name, size = 36 }: { logo?: string | null; name?: string; size?: number }) {
  if (!logo) return <PitouLogo size={size} symbolOnly />;
  return <img className="pt-brand-logo" src={logo} alt={name ? "Logo " + name : "Logo"} style={{ height: size, maxWidth: size * 3.2 }} />;
}
