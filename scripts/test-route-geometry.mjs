// Testes da geometria de rota dos mapas ao vivo (encaixe na rua, corte da rota, previsão).
import assert from "node:assert/strict";
import { cumulative, meters, pointAt, project, remainingEta, slice, travelPath } from "../lib/route-geometry.ts";

// Rua em "L" em Maringá: ~200 m para leste e ~200 m para norte.
const L = [[-51.9300, -23.4250], [-51.9280, -23.4250], [-51.9280, -23.4232]];
const cum = cumulative(L);
const total = cum[cum.length - 1];
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("ok -", name); };

ok("comprimento da rota", () => assert.ok(total > 390 && total < 420, String(total)));
ok("projeção encaixa GPS a ~20 m da rua", () => {
  const p = project(L, [-51.9290, -23.42518], cum);
  assert.ok(p.off > 15 && p.off < 25, String(p.off));
  assert.ok(Math.abs(p.point[1] - -23.4250) < 1e-9);
  assert.ok(Math.abs(p.along - total * 0.255) < 10, String(p.along));
});
ok("ponto e direção a meio caminho", () => {
  const a = pointAt(L, 100, cum);
  assert.ok(Math.abs(a.heading - 90) < 1);
  const b = pointAt(L, total - 50, cum);
  assert.ok(b.heading < 1 || b.heading > 359);
});
ok("corte guarda a esquina", () => {
  const s = slice(L, 100, total - 50, cum);
  assert.equal(s.length, 3);
  assert.deepEqual(s[1], L[1]);
  const len = cumulative(s).at(-1);
  assert.ok(Math.abs(len - (total - 150)) < 1, String(len));
});
ok("moto anda pela rua dobrando a esquina", () => {
  const from = pointAt(L, 150, cum).point, to = [-51.92805, -23.4245];
  const t = travelPath(L, from, to);
  assert.equal(t.onRoute, true);
  assert.ok(t.path.some(p => p[0] === L[1][0] && p[1] === L[1][1]), "passa pela esquina");
  assert.ok(Math.abs(t.end[0] - -51.9280) < 1e-9, "encaixado na rua");
});
ok("fora da rota vai em linha reta sem encaixar", () => {
  const to = [-51.9290, -23.4230];
  const t = travelPath(L, L[0], to);
  assert.equal(t.onRoute, false);
  assert.deepEqual(t.end, to);
  assert.equal(t.path.length, 2);
});
ok("GPS voltando uns metros não faz a moto dar ré pela rua", () => {
  const from = pointAt(L, 150, cum).point, to = pointAt(L, 140, cum).point;
  const t = travelPath(L, from, to);
  assert.equal(t.path.length, 2);
});
ok("sem rota: linha reta", () => {
  const t = travelPath(null, L[0], L[2]);
  assert.deepEqual(t.path, [L[0], L[2]]);
});
ok("previsão proporcional ao que falta", () => {
  assert.deepEqual(remainingEta(10, 4000, 2000), { minutes: 5, km: 2 });
  assert.equal(remainingEta(10, 4000, 30).minutes, 0);
  assert.equal(remainingEta(10, 4000, 200).minutes, 1);
});
ok("distância conhecida", () => assert.ok(Math.abs(meters([-51.93, -23.425], [-51.93, -23.424]) - 111.2) < 0.5));
console.log(`${n} testes passaram`);
