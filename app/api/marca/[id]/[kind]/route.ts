import { db } from "../../../../../lib/db";
import { validUuid } from "../../../../../lib/security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; kind: string }> };

// Logo ou imagem de fundo enviada pelo estabelecimento. A URL leva ?v=<data da troca>, então pode ficar em cache por muito tempo.
export async function GET(req: Request, { params }: Context) {
  const { id, kind } = await params;
  if (!validUuid(id) || (kind !== "logo" && kind !== "fundo")) return new Response("Não encontrado", { status: 404 });
  try {
    const rows = await db().query("SELECT mime,data FROM establishment_images WHERE establishment_id=$1 AND kind=$2", [id, kind]);
    if (!rows.length) return new Response("Não encontrado", { status: 404 });
    const bytes = Uint8Array.from(atob(String(rows[0].data)), c => c.charCodeAt(0));
    const versioned = new URL(req.url).searchParams.has("v");
    return new Response(bytes, {
      headers: {
        "Content-Type": String(rows[0].mime),
        "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch { return new Response("Indisponível", { status: 503 }); }
}
