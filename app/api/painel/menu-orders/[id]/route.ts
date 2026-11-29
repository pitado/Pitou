import { db } from "../../../../../lib/db";
import { fail, ok, readJson } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { validUuid } from "../../../../../lib/security";

export const runtime = "nodejs";

// Recusar um pedido do cardápio. Aceitar acontece ao criar o pedido (POST /api/painel/orders com menu_order_id).
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withAccount(req, async ({ establishment }) => {
    const { id } = await params;
    if (!validUuid(id)) return fail("Pedido não encontrado", 404);
    const body = await readJson(req);
    if (body.action !== "reject") return fail("Ação inválida");
    const rows = await db().query(
      "UPDATE menu_orders SET status='rejected',handled_at=now() WHERE id=$1 AND establishment_id=$2 AND status='pending' RETURNING id",
      [id, establishment.id]);
    if (!rows.length) return fail("Esse pedido já foi tratado.", 409);
    return ok({ ok: true });
  });
}
