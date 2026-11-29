import { db } from "../../../../lib/db";
import { fail, ok, readJson, text } from "../../../../lib/http";
import { withAccount } from "../../../../lib/panel";
import { publicBase } from "../../../../lib/billing";
import { hashToken, randomToken } from "../../../../lib/security";

export const runtime = "nodejs";
const MAX_PEOPLE = 20;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// Equipe: pessoas com acesso ao painel e convites em aberto. Só o dono vê e gerencia.
export async function GET(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const sql = db();
    const [members, invites] = await Promise.all([
      sql.query(`SELECT id,name,email,role,created_at,last_login_at FROM establishment_users
        WHERE establishment_id=$1 ORDER BY (role='owner') DESC,created_at`, [establishment.id]),
      sql.query(`SELECT id,name,email,role,created_at,expires_at FROM establishment_invites
        WHERE establishment_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC`, [establishment.id]),
    ]);
    return ok({ members, invites, max: MAX_PEOPLE });
  }, { permission: "owner", allowUnpaid: true });
}

// Convida alguém (ou gera um link novo para um convite em aberto do mesmo e-mail). O link aparece só nesta resposta.
export async function POST(req: Request) {
  return withAccount(req, async ({ establishment, user }) => {
    const body = await readJson(req);
    const name = text(body.name, 80), email = text(body.email, 160).toLowerCase();
    const role = body.role === "manager" ? "manager" : body.role === "staff" ? "staff" : "";
    if (name.length < 2) return fail("Informe o nome da pessoa");
    if (!emailOk(email)) return fail("Informe um e-mail válido");
    if (!role) return fail("Escolha o tipo de acesso");
    const sql = db();
    const taken = await sql.query("SELECT establishment_id FROM establishment_users WHERE lower(email)=$1", [email]);
    if (taken.length) return fail(taken[0].establishment_id === establishment.id
      ? "Essa pessoa já faz parte da equipe."
      : "Esse e-mail já tem uma conta no Pitou em outro estabelecimento. Peça para a pessoa usar outro e-mail.", 409);
    const token = randomToken();
    const hash = await hashToken(token);
    // Renova o convite em aberto do mesmo e-mail; senão cria um novo, respeitando o limite de pessoas.
    const renewed = await sql.query(`UPDATE establishment_invites SET name=$3,role=$4,token_hash=$5,created_by=$6,created_at=now(),expires_at=now()+interval '7 days'
      WHERE establishment_id=$1 AND lower(email)=$2 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING id`,
      [establishment.id, email, name, role, hash, user.id]);
    if (!renewed.length) {
      const rows = await sql.query(`INSERT INTO establishment_invites(establishment_id,name,email,role,token_hash,created_by)
        SELECT $1,$2,$3,$4,$5,$6 WHERE
          (SELECT count(*) FROM establishment_users WHERE establishment_id=$1)
          + (SELECT count(*) FROM establishment_invites WHERE establishment_id=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now()) < $7
        ON CONFLICT DO NOTHING RETURNING id`, [establishment.id, name, email, role, hash, user.id, MAX_PEOPLE]);
      if (!rows.length) return fail(`A equipe pode ter até ${MAX_PEOPLE} pessoas, contando convites em aberto.`, 409);
    }
    return ok({ invite_url: publicBase(req) + "/convite/" + token }, 201);
  }, { permission: "owner", allowUnpaid: true });
}
