"use client";

import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { api } from "../components/client";
import { asRole, roleHint, roleLabel } from "../../lib/roles";
import type { Overview } from "./types";

/** Minha conta: nome, senha e sessões. Qualquer pessoa da equipe usa. */
export default function MyAccountCard({ user, refresh }: { user: Overview["user"]; refresh: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const role = asRole(user.role);

  async function run(body: Record<string, unknown>, message: string, after?: () => void) {
    setBusy(true); setError(""); setSaved("");
    try {
      const r = await api<{ ended?: number }>("/api/painel/profile", { body });
      after?.();
      await refresh();
      setSaved(body.action === "logout_others" ? `${r.ended ? r.ended + " outro(s) aparelho(s) desconectado(s)" : "Nenhum outro aparelho conectado"}.` : message);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  function name(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    run({ action: "name", name: new FormData(ev.currentTarget).get("name") }, "Nome salvo.");
  }
  function password(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget, f = new FormData(form);
    if (f.get("next") !== f.get("confirm")) { setError("As senhas novas não são iguais."); return; }
    run({ action: "password", current: f.get("current"), next: f.get("next") }, "Senha trocada. Os outros aparelhos foram desconectados.", () => form.reset());
  }

  return <div className="pt-card pt-stack">
    <div>
      <h2><KeyRound size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Minha conta</h2>
      <p className="pt-muted" style={{ marginTop: 4 }}>{user.email} · <b>{roleLabel[role]}</b>. {roleHint[role]}</p>
    </div>
    <form className="pt-row" onSubmit={name} style={{ alignItems: "end" }}>
      <label className="pt-field pt-grow"><span>Seu nome</span><input name="name" required minLength={2} maxLength={80} defaultValue={user.name} autoComplete="name" /></label>
      <button className="pt-btn pt-btn-light" disabled={busy}>Salvar nome</button>
    </form>
    <form className="pt-stack" onSubmit={password}>
      <h3>Trocar senha</h3>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Senha atual</span><input name="current" type="password" required autoComplete="current-password" /></label>
        <label className="pt-field"><span>Nova senha</span><input name="next" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label className="pt-field"><span>Repita a nova senha</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
      </div>
      <div className="pt-row">
        <button className="pt-btn pt-btn-light" disabled={busy}>Trocar senha</button>
        <button type="button" className="pt-btn pt-btn-light" disabled={busy} onClick={() => run({ action: "logout_others" }, "")}>Sair dos outros aparelhos</button>
      </div>
    </form>
    {saved && <p className="pt-success" role="status">{saved}</p>}
    {error && <p className="pt-error" role="alert">{error}</p>}
  </div>;
}
