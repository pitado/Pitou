import { NextResponse } from "next/server";
import { db } from "../../../lib/db";
export const runtime = "nodejs";

/** Diz se o banco responde e, quando não responde, o motivo em termos gerais (sem revelar endereço ou senha). */
function reason(err: unknown) {
  if (!process.env.DATABASE_URL) return "DATABASE_URL ausente no Worker";
  const msg = String((err as Error)?.message || err);
  if (/password authentication failed|authentication/i.test(msg)) return "senha ou usuário do banco recusados";
  if (/does not exist/i.test(msg)) return "banco ou endpoint inexistente";
  if (/invalid|url/i.test(msg)) return "DATABASE_URL em formato inválido";
  return "falha de conexão com o Neon";
}

export async function GET() {
  try { await db()`SELECT 1`; return NextResponse.json({ status: "ok", database: "connected" }); }
  catch (err) {
    console.error("health: banco indisponível", err);
    return NextResponse.json({ status: "unavailable", reason: reason(err) }, { status: 503 });
  }
}
