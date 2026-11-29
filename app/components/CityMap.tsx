// Mapa ilustrado do Pitou: um bairro escuro desenhado à mão, com quarteirões em leve relevo,
// avenidas, rio com pontes, parque e nomes de rua sutis. A rota em verde-limão segue o traço
// contínuo da logo e termina no pino do destino.
//
// Ele é a referência de arte dos mapas do Pitou. Por enquanto a cena é fixa (página inicial);
// as cores e camadas daqui servem de guia para os mapas internos.

const W = 460, H = 320;

// Ruas: posição, largura e nome (vazio = rua sem nome).
type Street = { at: number; w: number; name?: string; main?: boolean };
const vStreets: Street[] = [
  { at: 64, w: 12 },
  { at: 178, w: 14, name: "R. Aurora" },
  { at: 300, w: 22, name: "Av. Central", main: true },
  { at: 404, w: 12, name: "R. Sabiá" },
];
const hStreets: Street[] = [
  { at: 58, w: 12, name: "R. do Porto" },
  { at: 176, w: 22, name: "Av. das Flores", main: true },
  { at: 272, w: 12, name: "R. Ipê" },
];

// Destino (porta do cliente) e entregador.
const DX = 238, DY = 176;
const CX = 300, CY = 228;
const trail = `M${W + 20} 272 L${CX + 18} 272 Q${CX} 272 ${CX} 254 L${CX} ${CY}`;
const route = `M${CX} ${CY} L${CX} ${DY + 18} Q${CX} ${DY} ${CX - 18} ${DY} L${DX} ${DY}`;

// Rio no canto de cima, cruzado por duas pontes.
const river = "M-20 92 C30 96 70 80 92 46 S118 -4 122 -20 L172 -20 C166 20 146 64 118 92 S50 146 -20 146 Z";
const bridges = [
  { x: 64 - 9, y: 76, w: 18, h: 62 },   // R. sem nome, vertical
  { x: 80, y: 58 - 8, w: 80, h: 16 },   // R. do Porto
];

// Gerador fixo, para os prédios saírem iguais no servidor e no navegador.
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

type Block = { x: number; y: number; w: number; h: number; kind: "city" | "park" | "plaza" | "home" };
function blocks(): Block[] {
  const xs = [-40, ...vStreets.map(s => s.at), W + 40];
  const ys = [-40, ...hStreets.map(s => s.at), H + 40];
  const out: Block[] = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    const left = i === 0 ? xs[0] : xs[i] + vStreets[i - 1].w / 2;
    const right = i === xs.length - 2 ? xs[i + 1] : xs[i + 1] - vStreets[i].w / 2;
    const top = j === 0 ? ys[0] : ys[j] + hStreets[j - 1].w / 2;
    const bottom = j === ys.length - 2 ? ys[j + 1] : ys[j + 1] - hStreets[j].w / 2;
    const kind: Block["kind"] = i === 3 && j === 2 ? "park" : i === 1 && j === 2 ? "plaza" : i === 2 && j === 1 ? "home" : "city";
    out.push({ x: left, y: top, w: right - left, h: bottom - top, kind });
  }
  return out;
}

const roofTones = ["#1B2130", "#1E2536", "#192030", "#212839"];
type Building = { x: number; y: number; w: number; h: number; z: number; tone: string; home?: boolean; vent?: boolean };
function buildings(b: Block, seed: number): Building[] {
  const rnd = seeded(seed);
  const pad = 6;
  const x0 = b.x + pad, y0 = b.y + pad, bw = b.w - pad * 2, bh = b.h - pad * 2;
  const cols = Math.max(1, Math.round(bw / 36)), rows = Math.max(1, Math.round(bh / 34));
  const out: Building[] = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    // Pátio interno nos quarteirões grandes.
    if (cols > 2 && rows > 2 && c > 0 && c < cols - 1 && r > 0 && r < rows - 1) continue;
    if (rnd() < .08) continue;
    const lw = bw / cols, lh = bh / rows;
    const z = 3 + Math.round(rnd() * 7);
    const x = x0 + c * lw + 2, y = y0 + r * lh + 2 + z, w = lw - 4, h = lh - 4 - z;
    if (w < 8 || h < 6) continue;
    out.push({ x, y, w, h, z, tone: roofTones[Math.floor(rnd() * roofTones.length)], vent: rnd() < .35 });
  }
  return out;
}

function pill(x: number, y: number, text: string, tone: "dark" | "lime" = "dark") {
  const w = Math.round(text.length * 9.6 + 30);
  const left = Math.min(Math.max(x - w / 2, 10), W - w - 10);
  return <g>
    <rect x={left} y={y - 15} width={w} height={34} rx={17} fill="#000" fillOpacity=".35" />
    <rect x={left} y={y - 17} width={w} height={34} rx={17}
      fill={tone === "lime" ? "currentColor" : "#080A10"} fillOpacity={tone === "lime" ? 1 : .94}
      stroke={tone === "lime" ? "#080A10" : "#fff"} strokeOpacity={tone === "lime" ? .6 : .14} strokeWidth={tone === "lime" ? 2 : 1} />
    <text x={left + w / 2} y={y + 6} textAnchor="middle" fontSize="16" fontWeight="700"
      fill={tone === "lime" ? "#0B1208" : "#F3F5FA"}>{text}</text>
  </g>;
}

export default function CityMap({ id = "pt-map", centerLabel = "Você", dotLabel }: {
  id?: string; centerLabel?: string; dotLabel: string;
}) {
  const all = blocks();
  const city = all.filter(b => b.kind === "city" || b.kind === "home");
  const park = all.find(b => b.kind === "park")!;
  const plaza = all.find(b => b.kind === "plaza")!;
  const homeBlock = all.find(b => b.kind === "home")!;
  const blds = city.flatMap((b, i) => buildings(b, 11 + i * 7));
  // A casa do cliente: o prédio do quarteirão do destino mais perto da porta.
  const home = blds.filter(b => b.x >= homeBlock.x && b.x < homeBlock.x + homeBlock.w && b.y > homeBlock.y && b.y < homeBlock.y + homeBlock.h)
    .sort((a, b) => Math.hypot(a.x + a.w / 2 - DX, a.y + a.h - DY) - Math.hypot(b.x + b.w / 2 - DX, b.y + b.h - DY))[0];
  if (home) home.home = true;

  const trees = (() => {
    const rnd = seeded(97);
    const pts: { x: number; y: number; r: number }[] = [];
    for (let k = 0; k < 26; k++) {
      const x = park.x + 12 + rnd() * (park.w - 24), y = park.y + 12 + rnd() * (park.h - 24);
      if (Math.hypot(x - (park.x + park.w * .62), y - (park.y + park.h * .56)) < 18) continue; // lago
      pts.push({ x, y, r: 4.5 + rnd() * 4 });
    }
    return pts.sort((a, b) => a.y - b.y);
  })();

  const g = (s: string) => `${id}-${s}`;
  const label = `${dotLabel} está a menos de 30 m de ${centerLabel === "Você" ? "você" : centerLabel}`;

  return <svg className="pt-citymap" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Mapa de chegada: ${label}`} fontFamily="var(--p-body)" style={{ color: "var(--lime, #C3EA5C)" }}>
    <style>{`
      .pt-citymap{display:block;width:100%;height:auto;border-radius:24px}
      .pt-citymap .cm-pulse{transform-box:fill-box;transform-origin:center;animation:cm-pulse 2.6s ease-out infinite}
      .pt-citymap .cm-pulse.b{animation-delay:1.3s}
      .pt-citymap .cm-flow{animation:cm-flow 1.2s linear infinite}
      .pt-citymap .cm-halo{transform-box:fill-box;transform-origin:center;animation:cm-halo 2s ease-in-out infinite}
      @keyframes cm-pulse{from{transform:scale(.4);opacity:.9}to{transform:scale(2.2);opacity:0}}
      @keyframes cm-flow{to{stroke-dashoffset:-26}}
      @keyframes cm-halo{50%{transform:scale(1.18);opacity:.55}}
      @media (prefers-reduced-motion:reduce){.pt-citymap .cm-pulse,.pt-citymap .cm-flow,.pt-citymap .cm-halo{animation:none}.pt-citymap .cm-pulse{opacity:0}}
    `}</style>
    <defs>
      <clipPath id={g("clip")}><rect width={W} height={H} rx="24" /></clipPath>
      <linearGradient id={g("water")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#0F2635" />
        <stop offset="1" stopColor="#0A1A26" />
      </linearGradient>
      <radialGradient id={g("glow")} cx={DX / W} cy={DY / H} r=".5">
        <stop offset="0" stopColor="currentColor" stopOpacity=".2" />
        <stop offset=".5" stopColor="currentColor" stopOpacity=".05" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={g("vignette")} cx=".5" cy=".55" r=".75">
        <stop offset=".55" stopColor="#05070C" stopOpacity="0" />
        <stop offset="1" stopColor="#05070C" stopOpacity=".75" />
      </radialGradient>
      <linearGradient id={g("cone")} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stopColor="currentColor" stopOpacity=".45" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
      <filter id={g("blur")} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
      <filter id={g("soft")} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" /></filter>
      <pattern id={g("waves")} width="26" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
        <path d="M0 6 q6.5 -4 13 0 t13 0" fill="none" stroke="#5FB4D9" strokeOpacity=".12" strokeWidth="1.2" />
      </pattern>
    </defs>

    <g clipPath={`url(#${g("clip")})`}>
      {/* Chão */}
      <rect width={W} height={H} fill="#0C0F16" />

      {/* Quarteirões (calçada) */}
      <g fill="#131824">
        {all.map((b, i) => <rect key={i} x={b.x + 2} y={b.y + 2} width={b.w - 4} height={b.h - 4} rx="7" />)}
      </g>

      {/* Praça com chafariz */}
      <g>
        <rect x={plaza.x + 8} y={plaza.y + 8} width={plaza.w - 16} height={plaza.h - 16} rx="10" fill="#151C22" />
        <path d={`M${plaza.x + 8} ${plaza.y + 8} L${plaza.x + plaza.w - 8} ${plaza.y + plaza.h - 8} M${plaza.x + plaza.w - 8} ${plaza.y + 8} L${plaza.x + 8} ${plaza.y + plaza.h - 8}`} stroke="#1D252E" strokeWidth="5" />
        <circle cx={plaza.x + plaza.w / 2} cy={plaza.y + plaza.h / 2} r="15" fill="#1D252E" />
        <circle cx={plaza.x + plaza.w / 2} cy={plaza.y + plaza.h / 2} r="9" fill={`url(#${g("water")})`} stroke="#5FB4D9" strokeOpacity=".3" />
        {[[.18, .22], [.82, .22], [.18, .8], [.82, .8]].map(([fx, fy], k) => <g key={k}>
          <circle cx={plaza.x + plaza.w * fx} cy={plaza.y + plaza.h * fy + 2} r="7" fill="#05070C" fillOpacity=".5" />
          <circle cx={plaza.x + plaza.w * fx} cy={plaza.y + plaza.h * fy} r="7" fill="#22331C" />
          <circle cx={plaza.x + plaza.w * fx - 2} cy={plaza.y + plaza.h * fy - 2} r="3" fill="currentColor" fillOpacity=".14" />
        </g>)}
      </g>

      {/* Parque com lago e caminho */}
      <g>
        <rect x={park.x + 6} y={park.y + 6} width={park.w - 12} height={park.h - 12} rx="12" fill="#141E15" />
        <path d={`M${park.x + 6} ${park.y + park.h * .3} C${park.x + park.w * .35} ${park.y + park.h * .2} ${park.x + park.w * .4} ${park.y + park.h * .8} ${park.x + park.w - 6} ${park.y + park.h * .72}`} fill="none" stroke="#1D2A1A" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx={park.x + park.w * .62} cy={park.y + park.h * .56} rx="15" ry="10" fill={`url(#${g("water")})`} stroke="#5FB4D9" strokeOpacity=".25" />
        {trees.map((t, k) => <g key={k}>
          <circle cx={t.x + 1} cy={t.y + 3} r={t.r} fill="#05070C" fillOpacity=".55" />
          <circle cx={t.x} cy={t.y} r={t.r} fill={k % 3 ? "#1F2F1B" : "#26391F"} />
          <circle cx={t.x - t.r * .3} cy={t.y - t.r * .3} r={t.r * .45} fill="currentColor" fillOpacity=".12" />
        </g>)}
      </g>

      {/* Prédios em leve relevo: fachada escura embaixo, telhado em cima */}
      <g>
        {blds.map((b, k) => <g key={k}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="2.5" fill="#05070C" fillOpacity=".6" transform="translate(2 3)" />
          <rect x={b.x} y={b.y - b.z + 2} width={b.w} height={b.h + b.z - 2} rx="2.5" fill={b.home ? "#2A3A14" : "#0A0D14"} />
          <rect x={b.x} y={b.y - b.z} width={b.w} height={b.h} rx="2.5" fill={b.home ? "#3B5216" : b.tone} />
          <path d={`M${b.x + 2.5} ${b.y - b.z + .6} H${b.x + b.w - 2.5}`} stroke={b.home ? "#C3EA5C" : "#fff"} strokeOpacity={b.home ? .55 : .07} strokeWidth="1.2" strokeLinecap="round" />
          {b.vent && !b.home && b.w > 14 && b.h > 12 && <rect x={b.x + b.w * .55} y={b.y - b.z + b.h * .3} width="5" height="4" rx="1" fill="#283044" />}
        </g>)}
      </g>

      {/* Rio */}
      <path d={river} fill={`url(#${g("water")})`} />
      <path d={river} fill={`url(#${g("waves")})`} />
      <path d={river} fill="none" stroke="#5FB4D9" strokeOpacity=".2" strokeWidth="1.5" />

      {/* Ruas */}
      <g strokeLinecap="butt">
        {vStreets.map((s, i) => <line key={"v" + i} x1={s.at} y1={-20} x2={s.at} y2={H + 20} stroke={s.main ? "#252D3D" : "#1D2432"} strokeWidth={s.w} />)}
        {hStreets.map((s, i) => <line key={"h" + i} x1={-20} y1={s.at} x2={W + 20} y2={s.at} stroke={s.main ? "#252D3D" : "#1D2432"} strokeWidth={s.w} />)}
        {/* Faixa central tracejada nas avenidas */}
        <g stroke="#FFD25A" strokeOpacity=".22" strokeWidth="1.4" strokeDasharray="8 8">
          {vStreets.filter(s => s.main).map((s, i) => <line key={i} x1={s.at} y1={-20} x2={s.at} y2={H + 20} />)}
          {hStreets.filter(s => s.main).map((s, i) => <line key={i} x1={-20} y1={s.at} x2={W + 20} y2={s.at} />)}
        </g>
        {/* Cruzamento das avenidas: miolo liso e faixas de pedestre */}
        <rect x={300 - 11} y={176 - 11} width="22" height="22" fill="#252D3D" />
        <g fill="#fff" fillOpacity=".1">
          {[-8, -4, 0, 4, 8].map(o => <g key={o}>
            <rect x={300 + o - 1.2} y={176 - 19} width="2.4" height="6" />
            <rect x={300 + o - 1.2} y={176 + 13} width="2.4" height="6" />
            <rect x={300 - 19} y={176 + o - 1.2} width="6" height="2.4" />
            <rect x={300 + 13} y={176 + o - 1.2} width="6" height="2.4" />
          </g>)}
        </g>
      </g>

      {/* Pontes */}
      {bridges.map((b, i) => <g key={i}>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#05070C" fillOpacity=".55" transform="translate(0 4)" filter={`url(#${g("soft")})`} />
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="#222A39" />
        {b.w > b.h
          ? <path d={`M${b.x} ${b.y + 1} H${b.x + b.w} M${b.x} ${b.y + b.h - 1} H${b.x + b.w}`} stroke="#3A4560" strokeWidth="2" />
          : <path d={`M${b.x + 1} ${b.y} V${b.y + b.h} M${b.x + b.w - 1} ${b.y} V${b.y + b.h}`} stroke="#3A4560" strokeWidth="2" />}
      </g>)}

      {/* Nomes de rua */}
      <g fill="#C9D1E3" fillOpacity=".3" fontSize="10" fontWeight="600" letterSpacing="1.4" style={{ textTransform: "uppercase" }}>
        <text x="380" y={176 + 3.6} textAnchor="middle">Av. das Flores</text>
        <text x="110" y={176 + 3.6} textAnchor="middle">Av. das Flores</text>
        <text x="245" y={58 + 3.4} textAnchor="middle" fontSize="8.5">R. do Porto</text>
        <text x="200" y={272 + 3.4} textAnchor="middle" fontSize="8.5">R. Ipê</text>
        <text transform={`translate(${300 + 3.6} 100) rotate(-90)`} textAnchor="middle">Av. Central</text>
        <text transform={`translate(${178 + 3} 232) rotate(-90)`} textAnchor="middle" fontSize="8.5">R. Aurora</text>
        <text transform={`translate(${404 + 3} 110) rotate(-90)`} textAnchor="middle" fontSize="8.5">R. Sabiá</text>
      </g>
      <text x="38" y="112" fill="#7CC4E4" fillOpacity=".35" fontSize="9" fontStyle="italic" letterSpacing="1.5" transform="rotate(-34 38 112)">Rio Claro</text>

      {/* Brilho do destino */}
      <rect width={W} height={H} fill={`url(#${g("glow")})`} />

      {/* Caminho já feito, apagado */}
      <path d={trail} fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" />

      {/* Zona de entrega, achatada como se o mapa estivesse inclinado */}
      <ellipse cx={DX} cy={DY} rx="66" ry="46" fill="currentColor" fillOpacity=".06" stroke="currentColor" strokeOpacity=".5" strokeWidth="1.6" strokeDasharray="2 6" strokeLinecap="round" />

      {/* Rota com brilho */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={route} stroke="currentColor" strokeWidth="14" strokeOpacity=".55" filter={`url(#${g("blur")})`} />
        <path d={route} stroke="#05070C" strokeWidth="13" strokeOpacity=".75" />
        <path d={route} stroke="currentColor" strokeWidth="8" />
        <path className="cm-flow" d={route} stroke="#0B1208" strokeOpacity=".4" strokeWidth="3" strokeDasharray="0.1 13" />
      </g>

      {/* Pino do destino */}
      <g transform={`translate(${DX} ${DY})`}>
        <ellipse className="cm-pulse" rx="14" ry="6" fill="none" stroke="currentColor" strokeWidth="2" />
        <ellipse className="cm-pulse b" rx="14" ry="6" fill="none" stroke="currentColor" strokeWidth="2" />
        <ellipse cy="1" rx="10" ry="4" fill="#000" fillOpacity=".6" filter={`url(#${g("soft")})`} />
        <circle r="3.5" fill="currentColor" />
        <g transform="translate(0 -2)">
          <path d="M0 0 C-4 -9 -16 -16 -16 -31 A16 16 0 1 1 16 -31 C16 -16 4 -9 0 0 Z" fill="currentColor" stroke="#05070C" strokeWidth="3" strokeLinejoin="round" />
          <path d="M-9 -40 A11 11 0 0 1 4 -43" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="2.4" strokeLinecap="round" />
          <circle cy="-31" r="7" fill="#05070C" />
          <circle cy="-31" r="2.8" fill="currentColor" />
        </g>
      </g>
      {pill(DX, DY - 66, centerLabel)}

      {/* Entregador indo para o norte */}
      <g transform={`translate(${CX} ${CY})`}>
        <path d="M0 -6 L-18 -50 Q0 -58 18 -50 Z" fill={`url(#${g("cone")})`} />
        <circle className="cm-halo" r="26" fill="currentColor" fillOpacity=".2" />
        <circle r="18" fill="#05070C" fillOpacity=".5" transform="translate(1.5 3)" filter={`url(#${g("soft")})`} />
        <circle r="17" fill="currentColor" stroke="#05070C" strokeWidth="3" />
        <circle r="17" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.2" strokeDasharray="20 200" transform="rotate(-150)" />
        <path d="M0 -9 L8 8 L0 3.5 L-8 8 Z" fill="#0B1208" strokeLinejoin="round" />
      </g>
      {pill(CX, CY + 46, dotLabel, "lime")}

      {/* Bússola e escala */}
      <g transform="translate(428 32)">
        <circle r="14" fill="#080A10" fillOpacity=".85" stroke="#fff" strokeOpacity=".12" />
        <path d="M0 -8 L4 2 L0 0 L-4 2 Z" fill="currentColor" />
        <text y="10" textAnchor="middle" fontSize="7" fontWeight="700" fill="#C9D1E3" fillOpacity=".7">N</text>
      </g>

      <rect width={W} height={H} fill={`url(#${g("vignette")})`} pointerEvents="none" />

      <g transform={`translate(22 ${H - 22})`}>
        <path d="M0 -4 V0 H44 V-4" fill="none" stroke="#C9D1E3" strokeOpacity=".55" strokeWidth="1.6" />
        <text x="52" y="1" fontSize="10" fontWeight="600" fill="#C9D1E3" fillOpacity=".6">30 m</text>
      </g>
    </g>
    <rect x=".5" y=".5" width={W - 1} height={H - 1} rx="23.5" fill="none" stroke="#fff" strokeOpacity=".08" />
  </svg>;
}
