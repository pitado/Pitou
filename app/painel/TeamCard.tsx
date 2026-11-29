"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Copy, MessageCircle, UserPlus, Users } from "lucide-react";
import { api, dateTime } from "../components/client";
import { asRole, roleHint, roleLabel, type Role } from "../../lib/roles";

type Member = { id: string; name: string; email: string; role: Role; created_at: string; last_login_at: string | null };
type Invite = { id: string; name: string; email: string; role: Role; created_at: string; expires_at: string };
type Team = { members: Member[]; invites: Invite[]; max: number };

const day = (v: string) => new Date(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Equipe: convida gerentes e atendentes por link, muda o acesso e remove. Só o dono vê. */
export default function TeamCard({ me, establishmentName }: { me: string; establishmentName: string }) {
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [role, setRole] = useState<Role>("staff");

  const load = useCallback(async () => {
    try { setTeam(await api<Team>("/api/painel/team")); }
    catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await fn(); await load(); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); setConfirm(null); }
  }
  function invite(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const body = { ...fields, role };
    run(async () => {
      const r = await api<{ invite_url: string }>("/api/painel/team", { body });
      setLink({ name: fields.name, url: r.invite_url });
      form.reset();
    });
  }
  const resend = (i: Invite) => run(async () => {
    const r = await api<{ invite_url: string }>("/api/painel/team", { body: { name: i.name, email: i.email, role: i.role } });
    setLink({ name: i.name, url: r.invite_url });
  });
  const changeRole = (id: string, next: Role) => run(() => api("/api/painel/team/" + id, { method: "PATCH", body: { role: next } }));
  const remove = (id: string) => run(() => api("/api/painel/team/" + id, { method: "DELETE" }));
  const message = link ? `Oi, ${link.name}! Este é o seu acesso ao painel do ${establishmentName} no Pitou. Abra o link e crie sua senha (vale por 7 dias): ${link.url}` : "";

  return <div className="pt-card pt-stack">
    <div>
      <h2><Users size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Equipe</h2>
      <p className="pt-muted" style={{ marginTop: 4 }}>Dê acesso ao painel para quem trabalha com você. Cada pessoa entra com o próprio e-mail e senha.</p>
    </div>

    {team && <div className="pt-table-wrap"><table className="pt-table pt-table-cards">
      <thead><tr><th>Pessoa</th><th>Acesso</th><th>Último acesso</th><th></th></tr></thead>
      <tbody>
        {team.members.map(m => <tr key={m.id}>
          <td data-label="Pessoa"><div className="pt-person"><b>{m.name}</b>{m.id === me ? " (você)" : ""}<span className="pt-small pt-muted">{m.email}</span></div></td>
          <td data-label="Acesso">{m.role === "owner" ? <span className="pt-badge">{roleLabel.owner}</span> :
            <select className="pt-input" aria-label={"Acesso de " + m.name} value={asRole(m.role)} disabled={busy} onChange={e => changeRole(m.id, asRole(e.target.value))}>
              <option value="manager">{roleLabel.manager}</option><option value="staff">{roleLabel.staff}</option>
            </select>}</td>
          <td data-label="Último acesso" className="pt-small pt-muted">{m.last_login_at ? dateTime(m.last_login_at) : "Ainda não entrou"}</td>
          <td>{m.role !== "owner" && (confirm === m.id
            ? <span className="pt-row" style={{ gap: 6 }}><button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={() => remove(m.id)}>Remover acesso</button><button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={() => setConfirm(null)}>Voltar</button></span>
            : <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => setConfirm(m.id)}>Remover</button>)}</td>
        </tr>)}
        {team.invites.map(i => <tr key={i.id}>
          <td data-label="Pessoa"><div className="pt-person"><b>{i.name}</b><span className="pt-small pt-muted">{i.email}</span></div></td>
          <td data-label="Acesso">{roleLabel[asRole(i.role)]}</td>
          <td data-label="Último acesso" className="pt-small pt-muted">Convite enviado, vale até {day(i.expires_at)}</td>
          <td><span className="pt-row" style={{ gap: 6 }}>
            <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => resend(i)}>Novo link</button>
            <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => remove(i.id)}>Cancelar</button>
          </span></td>
        </tr>)}
      </tbody>
    </table></div>}

    {link && <div className="pt-notice pt-stack">
      <b>Convite para {link.name} criado.</b>
      <span className="pt-small">Envie o link abaixo. Ele vale por 7 dias e só funciona uma vez. Por segurança, ele só aparece agora; se perder, gere um novo.</span>
      <input className="pt-input" readOnly value={link.url} aria-label="Link do convite" onFocus={e => e.currentTarget.select()} />
      <span className="pt-row" style={{ gap: 8 }}>
        <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={() => navigator.clipboard.writeText(message).catch(() => setError("Selecione e copie o link no campo acima."))}><Copy size={15} aria-hidden="true" /> Copiar mensagem</button>
        <a className="pt-btn pt-btn-green pt-btn-sm" href={"https://wa.me/?text=" + encodeURIComponent(message)} target="_blank" rel="noreferrer"><MessageCircle size={15} aria-hidden="true" /> Enviar no WhatsApp</a>
      </span>
    </div>}

    <form className="pt-stack" onSubmit={invite}>
      <h3>Convidar pessoa</h3>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Nome</span><input name="name" required minLength={2} maxLength={80} /></label>
        <label className="pt-field"><span>E-mail</span><input name="email" type="email" required maxLength={160} autoComplete="off" /></label>
      </div>
      <div className="pt-role-choices" role="radiogroup" aria-label="Tipo de acesso">
        {(["staff", "manager"] as const).map(r => <button key={r} type="button" role="radio" className="pt-choice" aria-checked={role === r} aria-pressed={role === r} onClick={() => setRole(r)}>
          <span><b>{roleLabel[r]}</b><br /><small className="pt-muted">{roleHint[r]}</small></span>
        </button>)}
      </div>
      {team && <p className="pt-small pt-muted">{team.members.length + team.invites.length} de {team.max} pessoas, contando convites em aberto.</p>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn" disabled={busy}><UserPlus size={17} aria-hidden="true" /> Criar convite</button>
    </form>
  </div>;
}
