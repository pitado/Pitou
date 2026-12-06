import { db } from "../../../../lib/db";
import { ok } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";

export const runtime = "nodejs";

// Consulta leve para o alerta de pedidos do app Android (roda a cada ~15 s com o app fechado):
// pedidos do cardápio aguardando confirmação e clientes que avisaram que estão prontos.
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const sql = db();
    const [menu, ready] = await Promise.all([
      sql.query(`SELECT id,customer_name,total::float8 AS total,jsonb_array_length(coalesce(items,'[]'::jsonb))::int AS items,created_at
        FROM menu_orders WHERE establishment_id=$1 AND status='pending' AND created_at>now()-interval '1 day' ORDER BY created_at LIMIT 20`,
        [establishment.id]).catch(() => []),
      sql.query(`SELECT id,number,customer_name FROM orders WHERE establishment_id=$1 AND demo_session_id IS NULL AND customer_ready=true
        AND status IN ('preparing','on_route','arrived') ORDER BY created_at LIMIT 20`, [establishment.id]).catch(() => []),
    ]);
    return ok({ establishment: establishment.name, menuOrders: menu, ready });
  });
}
