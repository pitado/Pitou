import { db } from "../../../../lib/db";
import { hashPassword, SESSION_COOKIE, verifyPassword } from "../../../../lib/auth";
import { fail, ok, readJson, text } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { sha256 } from "../../../../lib/security";

export const runtime = "nodejs";

function sessionHash(req: Request) {
  const raw = req.headers.get("cookie") || "";
  const token = raw.split(";").map(p => p.trim()).find(p => p.startsWith(SESSION_COOKIE + "="))?.slice(SESSION_COOKIE.length + 1) || "";
  return sha256(token);
}

// Minha conta: nome, troca de senha e sair dos outros aparelhos. Vale para qualquer pessoa da equipe.
export async function POST(req: Request) {
  return withAccount(req, async ({ user }) => {
    const body = await readJson(req);
    const sql = db();
    if (body.action === "name") {
      const name = text(body.name, 80);
      if (name.length < 2) return fail("Informe seu nome");
      await sql.query("UPDATE establishment_users SET name=$2 WHERE id=$1", [user.id, name]);
      return ok({ ok: true });
    }
    if (body.action === "password") {
      const current = typeof body.current === "string" ? body.current.slice(0, 200) : "";
      const next = typeof body.next === "string" ? body.next : "";
      if (next.length < 8 || next.length > 200) return fail("A nova senha precisa ter pelo menos 8 caracteres");
      const rows = await sql.query("SELECT password_hash FROM establishment_users WHERE id=$1", [user.id]);
      if (!rows.length || !(await verifyPassword(current, String(rows[0].password_hash)))) return fail("A senha atual está incorreta", 400);
      await sql.query("UPDATE establishment_users SET password_hash=$2 WHERE id=$1", [user.id, await hashPassword(next)]);
      // Trocou a senha: encerra as sessões dos outros aparelhos e mantém esta.
      await sql.query("DELETE FROM user_sessions WHERE user_id=$1 AND token_hash<>$2", [user.id, await sessionHash(req)]);
      return ok({ ok: true });
    }
    if (body.action === "logout_others") {
      const rows = await sql.query("DELETE FROM user_sessions WHERE user_id=$1 AND token_hash<>$2 RETURNING 1", [user.id, await sessionHash(req)]);
      return ok({ ok: true, ended: rows.length });
    }
    return fail("Ação inválida");
  }, { allowUnpaid: true });
}
