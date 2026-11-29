"use client";

import { useEffect, useState, type FormEvent } from "react";
import PitouLogo from "../../components/PitouLogo";
import { api } from "../../components/client";
import { roleHint, roleLabel, asRole } from "../../../lib/roles";

type Invite = { name: string; email: string; role: string; establishment: string };

/** Página do link de convite: a pessoa escolhe a senha e entra no painel do estabelecimento. */
export default function InviteForm({ token }: { token: string }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Invite>("/api/invite/" + encodeURIComponent(token)).then(setInvite).catch(err => setError((err as Error).message));
  }, [token]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (data.password !== data.confirm) { setError("As senhas não são iguais."); return; }
    setBusy(true); setError("");
    try {
      await api("/api/invite/" + encodeURIComponent(token), { body: { name: data.name, password: data.password } });
      location.assign("/painel");
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  const role = asRole(invite?.role);
  return <main className="pt pt-auth pt-auth-solo">
    <div className="pt-auth-side">
      <a className="pt-auth-brand" href="/" aria-label="Pitou, página inicial"><PitouLogo size={40} symbolOnly /></a>
      <div className="pt-auth-center"><div className="pt-auth-card">
        {!invite && !error && <p className="pt-muted">Carregando convite…</p>}
        {!invite && error && <>
          <h1>Convite indisponível</h1>
          <p className="pt-error" role="alert">{error}</p>
          <p className="pt-auth-links"><a href="/entrar">Já tenho conta, entrar</a></p>
        </>}
        {invite && <>
          <div>
            <h1>Entre na equipe de {invite.establishment}</h1>
            <p className="pt-muted" style={{ marginTop: 10, fontSize: 17 }}>Seu acesso será de <b>{roleLabel[role]}</b>. {roleHint[role]}</p>
          </div>
          <form className="pt-stack" onSubmit={submit}>
            <label className="pt-field"><span>E-mail</span><input value={invite.email} readOnly autoComplete="username" /></label>
            <label className="pt-field"><span>Seu nome</span><input name="name" required minLength={2} maxLength={80} defaultValue={invite.name} autoComplete="name" /></label>
            <label className="pt-field"><span>Crie uma senha</span><input name="password" type="password" required minLength={8} autoComplete="new-password" /><small className="pt-muted" style={{ fontWeight: 450 }}>Pelo menos 8 caracteres.</small></label>
            <label className="pt-field"><span>Repita a senha</span><input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
            {error && <p className="pt-error" role="alert">{error}</p>}
            <button className="pt-btn pt-btn-block" disabled={busy}>{busy ? "Aguarde…" : "Aceitar convite e entrar"}</button>
          </form>
          <p className="pt-small pt-muted">Depois, entre sempre em pitou.com.br/entrar com este e-mail e a senha.</p>
        </>}
      </div></div>
    </div>
  </main>;
}
