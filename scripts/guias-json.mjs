// Lista os guias em JSON (slug, título e capa) para o gerador de imagens de compartilhamento.
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith(".") && !/\\.\\w+$/.test(s)) return next(s + ".ts", c); throw e; } }`));
const { guias } = await import("../lib/guias/index.ts");
console.log(JSON.stringify(guias.map(g => ({ slug: g.slug, titulo: g.titulo, capa: g.capa.src }))));
