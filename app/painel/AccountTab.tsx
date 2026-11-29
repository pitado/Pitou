"use client";

import { useState, type FormEvent } from "react";
import { MapPin } from "lucide-react";
import { api, brl } from "../components/client";
import type { Overview } from "./types";
import Subscription from "./Subscription";
import TeamCard from "./TeamCard";
import InvoicesCard from "./InvoicesCard";
import MyAccountCard from "./MyAccountCard";
import { can } from "../../lib/roles";

export default function AccountTab({ data, refresh }: { data: Overview; refresh: () => Promise<void> }) {
  const { establishment: e, plan, user } = data;
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);

  async function save(body: Record<string, unknown>, message: string) {
    setBusy(true); setError(""); setSaved("");
    try { await api("/api/painel/settings", { method: "PATCH", body }); await refresh(); setSaved(message); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  function profile(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const body: Record<string, unknown> = Object.fromEntries(new FormData(ev.currentTarget));
    if (point) { body.latitude = point.lat; body.longitude = point.lng; }
    save(body, "Dados salvos.");
  }
  function locate() {
    if (!navigator.geolocation) { setError("Este navegador não informa a localização."); return; }
    navigator.geolocation.getCurrentPosition(
      p => setPoint({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setError("Não foi possível obter a localização. Verifique a permissão do navegador."),
      { enableHighAccuracy: true, timeout: 15000 });
  }

  function billingData(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    save(Object.fromEntries(new FormData(ev.currentTarget)), "Dados de cobrança salvos.");
  }

  const extraTotal = plan.extraCouriers * plan.extraCourierPrice;
  const owner = can(user.role, "owner"), manager = can(user.role, "manage");
  return <>
    {owner && <>
    <Subscription onChange={refresh} />
    <div className="pt-card pt-stack">
      <h2>Seu plano</h2>
      <div className="pt-table-wrap"><table className="pt-table">
        <tbody>
          <tr><td>Plano Pitou (até {plan.includedCouriers} entregadores)</td><td className="pt-num">{brl(plan.basePrice)}</td></tr>
          <tr><td>Entregadores adicionais: {plan.extraCouriers} × {brl(plan.extraCourierPrice)}</td><td className="pt-num">{brl(extraTotal)}</td></tr>
          <tr><td>Menu Digital Próprio {plan.menuEnabled ? "(ativo)" : "(desativado)"}</td><td className="pt-num">{brl(plan.menuEnabled ? plan.menuPrice : 0)}</td></tr>
          <tr><td><b>Mensalidade</b></td><td className="pt-num"><b>{brl(plan.monthly)}</b></td></tr>
        </tbody>
      </table></div>
      <div className="pt-row">
        <span className="pt-muted">Vagas adicionais de entregador:</span>
        <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy || plan.extraCouriers === 0} onClick={() => save({ extra_couriers: plan.extraCouriers - 1 }, "Vaga removida.")}>− Remover vaga</button>
        <b>{plan.extraCouriers}</b>
        <button className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => save({ extra_couriers: plan.extraCouriers + 1 }, "Vaga adicionada.")}>+ Adicionar vaga</button>
      </div>
      <p className="pt-small pt-muted">Sem fidelidade. Cancele quando quiser e pague somente enquanto utilizar. Mudanças nas vagas ou no Menu Digital ajustam o valor da assinatura a partir da próxima cobrança.</p>
    </div>
    <InvoicesCard />
    <TeamCard me={user.id} establishmentName={e.name} />
    </>}
    {manager &&     <form className="pt-card pt-stack" onSubmit={profile}>
      <h2>Dados do estabelecimento</h2>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Nome</span><input name="name" required minLength={2} defaultValue={e.name} /></label>
        <label className="pt-field"><span>Telefone / WhatsApp</span><input name="phone" inputMode="tel" defaultValue={e.phone || ""} /></label>
      </div>
      <label className="pt-field"><span>Endereço (ponto de saída das entregas)</span><input name="address" defaultValue={e.address || ""} placeholder="Rua, número, bairro, cidade" /></label>
      <div className="pt-row">
        <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={locate}><MapPin size={16} /> Usar minha localização atual</button>
        <span className="pt-small pt-muted">{point ? "Localização capturada. Salve para gravar." : e.latitude != null ? "Localização no mapa definida." : "Sem localização no mapa ainda."}</span>
      </div>
      {saved && <p className="pt-success">{saved}</p>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn" disabled={busy}>Salvar dados</button>
    </form>}
    {owner && <form className="pt-card pt-stack" onSubmit={billingData}>
      <div>
        <h2>Dados para cobrança</h2>
        <p className="pt-muted" style={{ marginTop: 4 }}>Opcional. Usados para preencher o Pix e para contato sobre a sua assinatura.</p>
      </div>
      <div className="pt-form-grid">
        <label className="pt-field"><span>Razão social ou nome completo</span><input name="legal_name" maxLength={120} defaultValue={e.legal_name || ""} autoComplete="organization" /></label>
        <label className="pt-field"><span>CPF ou CNPJ</span><input name="document" inputMode="numeric" maxLength={18} defaultValue={e.document || ""} /></label>
      </div>
      <label className="pt-field"><span>E-mail para avisos de cobrança</span><input name="contact_email" type="email" maxLength={160} defaultValue={e.contact_email || ""} placeholder={user.email} /></label>
      <button className="pt-btn pt-btn-light" disabled={busy}>Salvar dados de cobrança</button>
    </form>}
    <MyAccountCard user={user} refresh={refresh} />
  </>;
}
