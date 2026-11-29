import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
import { hashPassword, startSession } from "../../../../lib/auth";
import { fail, ok, privateHeaders, readJson, text } from "../../../../lib/http";
import { hashToken, originAllowed, validAccessToken } from "../../../../lib/security";

export const runtime = "nodejs";
type Context = { params: Promise<{ token: string }> };

async function findInvite(token: string) {
  const rows = await db().query(`SELECT i.id,i.name,i.email,i.role,e.name AS establishment_name FROM establishment_invites i
    JOIN establishments e ON e.id=i.establishment_id
    WHERE i.token_hash=$1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()`, [await hashToken(token)]);
  return rows[0] || null;
}

// Mostra para quem é o convite (sem revelar nada além do nome do estabelecimento e do papel).
export async function GET(_req: Request, { params }: Context) {
  const token = (await params).token;
  if (!validAccessToken(token)) return fail("Convite inválido", 404);
  try {
    const invite = await findInvite(token);
    if (!invite) return fail("Este convite expirou, já foi usado ou foi cancelado. Peça um link novo ao dono da conta.", 404);
    return ok({ name: invite.name, email: invite.email, role: invite.role, establishment: invite.establishment_name });
  } catch { return fail("Serviço indisponível. Tente novamente.", 503); }
}

// Aceita o convite: cria o acesso com a senha escolhida e já entra no painel.
export async function POST(req: Request, { params }: Context) {
  if (!originAllowed(req)) return fail("Origem não autorizada", 403);
  const token = (await params).token;
  if (!validAccessToken(token)) return fail("Convite inválido", 404);
  const body = await readJson(req);
  const name = text(body.name, 80);
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2) return fail("Informe seu nome");
  if (password.length < 8 || password.length > 200) return fail("A senha precisa ter pelo menos 8 caracteres");
  try {
    const sql = db();
    const hash = await hashPassword(password);
    // Marca o convite como usado e cria o acesso na mesma instrução: um link não cria duas contas.
    const rows = await sql.query(`WITH used AS (
        UPDATE establishment_invites SET accepted_at=now()
        WHERE token_hash=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()
          AND NOT EXISTS(SELECT 1 FROM establishment_users u WHERE lower(u.email)=lower(establishment_invites.email))
        RETURNING establishment_id,email,role,created_by
      ) INSERT INTO establishment_users(establishment_id,name,email,password_hash,role,invited_by,last_login_at)
      SELECT establishment_id,$2,lower(email),$3,role,created_by,now() FROM used RETURNING id`, [await hashToken(token), name, hash]);
    if (!rows.length) return fail("Este convite expirou, já foi usado ou o e-mail já tem uma conta. Peça um link novo ao dono da conta.", 409);
    const res = NextResponse.json({ ok: true }, { status: 201, headers: privateHeaders });
    await startSession(res, String(rows[0].id));
    return res;
  } catch (err) {
    if (String((err as { code?: string })?.code) === "23505") return fail("Esse e-mail já tem uma conta no Pitou. Entre com a sua senha.", 409);
    return fail("Não foi possível aceitar o convite agora. Tente novamente.", 503);
  }
}
