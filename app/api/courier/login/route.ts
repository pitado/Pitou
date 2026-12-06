import { db } from "../../../../lib/db";
import { digits, fail, ok, readJson } from "../../../../lib/http";
import { hashToken, originAllowed, randomToken, sha256 } from "../../../../lib/security";

export const runtime = "nodejs";

/**
 * Entrada do entregador no app: telefone cadastrado + código de 6 dígitos gerado pelo estabelecimento.
 * Devolve um novo acesso do entregador (o link antigo dele deixa de valer, como em "Gerar novo link").
 */
export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("Origem não autorizada", 403);
  const body = await readJson(req);
  let phone = digits(body.phone);
  if (phone.length >= 12 && phone.startsWith("55")) phone = phone.slice(2);
  const code = digits(body.code);
  if (phone.length < 10 || code.length !== 6) return fail("Informe o telefone com DDD e o código de 6 dígitos");
  const sql = db();
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown";
  const bucket = Math.floor(Date.now() / 900000);
  const rate = await sql.query(
    "INSERT INTO courier_login_rate(ip_hash,bucket) VALUES($1,$2) ON CONFLICT(ip_hash,bucket) DO UPDATE SET attempts=courier_login_rate.attempts+1 RETURNING attempts",
    [await sha256(ip), bucket]);
  if (Number(rate[0]?.attempts) > 10) return fail("Muitas tentativas. Aguarde alguns minutos.", 429);
  await sql.query("DELETE FROM courier_login_rate WHERE bucket<$1", [bucket - 96]);

  const candidates = await sql.query(
    `SELECT c.id,c.app_code_hash FROM couriers c
     WHERE c.active=true AND c.demo_session_id IS NULL AND c.app_code_hash IS NOT NULL AND c.app_code_expires_at>now()
       AND right(c.phone,10)=right($1,10)`, [phone]);
  for (const c of candidates) {
    if (c.app_code_hash !== await hashToken(c.id + ":" + code)) continue;
    const token = randomToken();
    await sql.query(
      `INSERT INTO courier_access_tokens(courier_id,token_hash,revoked_at) VALUES($1,$2,NULL)
       ON CONFLICT(courier_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=now(),revoked_at=NULL`, [c.id, await hashToken(token)]);
    // O código vale uma vez só.
    await sql.query("UPDATE couriers SET app_code_hash=NULL,app_code_expires_at=NULL WHERE id=$1", [c.id]);
    return ok({ token });
  }
  return fail("Telefone ou código errado. Peça um código novo ao estabelecimento.", 401);
}
