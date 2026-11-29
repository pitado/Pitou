import { db } from "../../../../lib/db";
import { fail, ok, readJson } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { cleanTheme } from "../../../../lib/brand";

export const runtime = "nodejs";

const limits = { logo: 300_000, fundo: 700_000 } as const;
type Kind = keyof typeof limits;
const kindOf = (v: unknown): Kind | null => v === "logo" || v === "fundo" ? v : null;

// Só imagens rasterizadas (o painel reduz fotos e converte SVG no navegador antes de enviar).
const signatures: Record<string, (b: Uint8Array) => boolean> = {
  "image/png": b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  "image/jpeg": b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": b => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
};

/** Grava a URL da imagem: a logo vai em logo_url; o fundo vai em theme.bg_image. */
async function link(eid: string, kind: Kind, url: string | null) {
  const sql = db();
  if (kind === "logo") { await sql.query("UPDATE establishments SET logo_url=$2,updated_at=now() WHERE id=$1", [eid, url]); return; }
  const rows = await sql.query("SELECT theme FROM establishments WHERE id=$1", [eid]);
  const theme = { ...cleanTheme(rows[0]?.theme), bg_image: url };
  await sql.query("UPDATE establishments SET theme=$2::jsonb,updated_at=now() WHERE id=$1", [eid, JSON.stringify(cleanTheme(theme))]);
}

// Envia a logo (substitui o "P" do Pitou) ou a imagem de fundo, como data URL em base64.
export async function POST(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const body = await readJson(req);
    const kind = kindOf(body.kind);
    if (!kind) return fail("Tipo de imagem inválido");
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof body.image === "string" ? body.image : "");
    if (!m) return fail("Envie a imagem em PNG, JPG ou WebP");
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)); } catch { return fail("Imagem inválida"); }
    if (bytes.length > limits[kind]) return fail("A imagem ficou grande demais. Use uma menor.", 413);
    if (!signatures[m[1]](bytes)) return fail("Imagem inválida");
    const eid = establishment.id;
    await db().query(
      `INSERT INTO establishment_images(establishment_id,kind,mime,data,updated_at) VALUES($1,$2,$3,$4,now())
       ON CONFLICT (establishment_id,kind) DO UPDATE SET mime=EXCLUDED.mime,data=EXCLUDED.data,updated_at=now()`, [eid, kind, m[1], m[2]]);
    const url = `/api/marca/${eid}/${kind}?v=${Date.now().toString(36)}`;
    await link(eid, kind, url);
    return ok({ ok: true, url });
  }, { permission: "manage" });
}

// Remove a logo (volta o "P" do Pitou) ou a imagem de fundo. /api/painel/marca?kind=logo|fundo
export async function DELETE(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const kind = kindOf(new URL(req.url).searchParams.get("kind"));
    if (!kind) return fail("Tipo de imagem inválido");
    await db().query("DELETE FROM establishment_images WHERE establishment_id=$1 AND kind=$2", [establishment.id, kind]);
    await link(establishment.id, kind, null);
    return ok({ ok: true });
  }, { permission: "manage" });
}
