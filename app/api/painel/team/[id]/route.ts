import { db } from "../../../../../lib/db";
import { fail, ok, readJson } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { validUuid } from "../../../../../lib/security";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

// Muda o papel de alguém da equipe (gerente ou atendente). O dono não muda o próprio papel por aqui.
export async function PATCH(req: Request, { params }: Context) {
  return withAccount(req, async ({ establishment }) => {
    const id = (await params).id;
    if (!validUuid(id)) return fail("Pessoa inválida");
    const body = await readJson(req);
    const role = body.role === "manager" ? "manager" : body.role === "staff" ? "staff" : "";
    if (!role) return fail("Escolha o tipo de acesso");
    const sql = db();
    const rows = await sql.query("UPDATE establishment_users SET role=$3 WHERE id=$1 AND establishment_id=$2 AND role<>'owner' RETURNING id", [id, establishment.id, role]);
    if (!rows.length) {
      const invite = await sql.query(`UPDATE establishment_invites SET role=$3 WHERE id=$1 AND establishment_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id`, [id, establishment.id, role]);
      if (!invite.length) return fail("Pessoa não encontrada", 404);
    }
    return ok({ ok: true });
  }, { permission: "owner", allowUnpaid: true });
}

// Remove alguém da equipe (encerra as sessões na hora) ou cancela um convite em aberto.
export async function DELETE(req: Request, { params }: Context) {
  return withAccount(req, async ({ establishment }) => {
    const id = (await params).id;
    if (!validUuid(id)) return fail("Pessoa inválida");
    const sql = db();
    const removed = await sql.query("DELETE FROM establishment_users WHERE id=$1 AND establishment_id=$2 AND role<>'owner' RETURNING id", [id, establishment.id]);
    if (!removed.length) {
      const revoked = await sql.query("UPDATE establishment_invites SET revoked_at=now() WHERE id=$1 AND establishment_id=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id", [id, establishment.id]);
      if (!revoked.length) return fail("Pessoa não encontrada", 404);
    }
    return ok({ ok: true });
  }, { permission: "owner", allowUnpaid: true });
}
