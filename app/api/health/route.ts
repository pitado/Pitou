import { NextResponse } from "next/server";
import { db } from "../../../lib/db";
import { runtimeEnv } from "../../../lib/runtime-env";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Diz se o banco responde e, quando não responde, o motivo em termos gerais (sem revelar endereço ou senha). */
function reason(err: unknown) {
  if (!runtimeEnv("DATABASE_URL")) return "DATABASE_URL ausente no Worker";
  const msg = String((err as Error)?.message || err);
  if (/password authentication failed|authentication/i.test(msg)) return "senha ou usuário do banco recusados";
  if (/column .*does not exist|relation .*does not exist/i.test(msg)) return "estrutura do banco desatualizada";
  if (/does not exist/i.test(msg)) return "banco ou endpoint inexistente";
  if (/invalid|url/i.test(msg)) return "DATABASE_URL em formato inválido";
  return "falha de conexão com o Neon";
}

export async function GET() {
  try {
    const sql = db();
    await sql`SELECT 1`;
    // Validate the schema used by the brand and panel without reading customer data.
    await sql`SELECT theme, customer_message FROM establishments LIMIT 0`;
    await sql`SELECT establishment_id, kind FROM establishment_images LIMIT 0`;
    return NextResponse.json({ status: "ok", database: "connected" }, { headers: { "Cache-Control": "no-store" } });
  }
  catch (err) {
    const detail = reason(err);
    console.error("health: banco indisponível", detail);
    return NextResponse.json({ status: "unavailable", reason: detail }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
