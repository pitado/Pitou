import { db } from "../../../../lib/db";
import { ok, fail, readJson, text } from "../../../../lib/http";
import { originAllowed, randomToken, sha256 } from "../../../../lib/security";
import { runtimeEnv } from "../../../../lib/runtime-env";

export const runtime = "nodejs";
const message = "Se houver uma conta com esse e-mail, você receberá um link para redefinir a senha.";

export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("Origem não autorizada", 403);
  const body = await readJson(req);
  const email = text(body.email, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("E-mail inválido");
  const key = runtimeEnv("RESEND_API_KEY"), from = runtimeEnv("PITOU_EMAIL_FROM");
  if (!key || !from) return fail("Recuperação temporariamente indisponível. Tente novamente mais tarde.", 503);
  try {
    const sql = db();
    const ip = req.headers.get("cf-connecting-ip") || "unknown";
    const bucket = Math.floor(Date.now() / 900000);
    const rate = await sql.query(
      "INSERT INTO password_reset_rate(ip_hash,bucket) VALUES($1,$2) ON CONFLICT(ip_hash,bucket) DO UPDATE SET attempts=password_reset_rate.attempts+1 RETURNING attempts",
      [await sha256(ip), bucket]);
    if (Number(rate[0]?.attempts) > 12) return fail("Muitas solicitações. Aguarde alguns minutos.", 429);
    await sql.query("DELETE FROM password_reset_rate WHERE bucket<$1", [bucket-96]);
    const token = randomToken();
    const hash = await sha256(token);
    const rows = await sql.query(
      `INSERT INTO password_resets(user_id,token_hash,expires_at)
       SELECT id,$2,now()+interval '30 minutes' FROM establishment_users WHERE lower(email)=$1
       ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=now(),expires_at=excluded.expires_at
       WHERE password_resets.created_at<now()-interval '2 minutes' RETURNING user_id`, [email,hash]);
    if (rows.length) {
      const qa = runtimeEnv("NEON_LOCAL_ENDPOINT") === "http://127.0.0.1:4444/sql" && key === "qa-local-email-only";
      const link = (qa ? "http://localhost:3000" : "https://pitou.com.br") + "/recuperar-senha#token=" + token;
      try {
        const res = await fetch(qa ? "http://127.0.0.1:4447/emails" : "https://api.resend.com/emails", {
          method: "POST", headers: { Authorization: "Bearer "+key, "Content-Type":"application/json" },
          body: JSON.stringify({ from, to:[email], subject:"Redefina sua senha no Pitou",
            text:"Você solicitou a recuperação de senha do Pitou. Acesse "+link+" em até 30 minutos. Se não solicitou, ignore esta mensagem.",
            html:'<div style="font-family:Arial,sans-serif;color:#111"><h1>Redefina sua senha</h1><p>Você solicitou a recuperação de senha no Pitou.</p><p><a href="'+link+'" style="background:#bde958;color:#111;padding:14px 20px;border-radius:12px;display:inline-block;text-decoration:none">Criar nova senha</a></p><p>O link expira em 30 minutos. Se não solicitou, ignore este e-mail.</p></div>' }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error("email delivery rejected");
      } catch {
        // Permite nova tentativa sem expor ao solicitante se a conta existe.
        await sql.query("DELETE FROM password_resets WHERE token_hash=$1",[hash]);
        console.error("password reset: email delivery failed");
      }
    }
    return ok({ message });
  } catch {
    console.error("password reset: service unavailable");
    return fail("Recuperação temporariamente indisponível. Tente novamente mais tarde.", 503);
  }
}
