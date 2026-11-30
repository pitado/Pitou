import { db } from "../../../../lib/db";
import { hashPassword } from "../../../../lib/auth";
import { ok, fail, readJson } from "../../../../lib/http";
import { originAllowed, validAccessToken, sha256 } from "../../../../lib/security";

export const runtime = "nodejs";
export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("Origem não autorizada",403);
  const body = await readJson(req);
  const token = body.token, password = body.password;
  if (!validAccessToken(token)) return fail("Link inválido ou expirado.");
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return fail("A senha deve ter entre 8 e 200 caracteres.");
  try {
    const sql = db(), hash = await sha256(token);
    const exists = await sql.query("SELECT 1 FROM password_resets WHERE token_hash=$1 AND expires_at>now()",[hash]);
    if (!exists.length) return fail("Link inválido ou expirado.");
    const passwordHash = await hashPassword(password);
    // Consumo atômico: somente uma solicitação pode usar este token.
    const rows = await sql.query(
      `WITH consumed AS (DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING user_id),
       changed AS (UPDATE establishment_users SET password_hash=$2 WHERE id IN (SELECT user_id FROM consumed) RETURNING id,email),
       revoked AS (DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM changed)),
       cleared AS (DELETE FROM login_failures WHERE lower(email) IN (SELECT lower(email) FROM changed))
       SELECT id FROM changed`,[hash,passwordHash]);
    if (!rows.length) return fail("Link inválido ou expirado.");
    return ok({ ok:true });
  } catch {
    console.error("password reset: update failed");
    return fail("Não foi possível redefinir a senha. Tente novamente.",503);
  }
}
