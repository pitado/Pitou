"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CreditCard, QrCode, Copy } from "lucide-react";
import { api, brl } from "../components/client";
import PixQr from "../components/PixQr";
import type { Access } from "./types";

type Pix = { id:string;status:string;amount:number;expiresAt:string;coveredUntil:string|null;extraCouriers:number;menuEnabled:boolean;payerEmail:string;hasPayment:boolean;code:string|null;qr:string|null };
type Billing = {
  canManage?: boolean;
  billingMethod:"pix"|"card"|null;
  pix:Pix|null;
  access: Access;
  user: { name: string; email: string };
  establishment?: { name: string; document: string | null };
  subscription: { status: string | null; amount: number | null; payerEmail: string | null; paidUntil: string | null; exists: boolean };
  plan: { extraCouriers: number; menuEnabled: boolean; monthly: number; basePrice: number; includedCouriers: number; extraCourierPrice: number; menuPrice: number };
  trialDays: number;
  paymentsConfigured: boolean;
  paymentsMode: "test" | "live" | null;
};

const day = (v: string | null | undefined) => v ? new Date(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" }) : "";
const statusText: Record<string, string> = {
  authorized: "ativa", pending: "aguardando pagamento", paused: "pausada", cancelled: "cancelada",
};

/** Assinatura do Pitou pelo Mercado Pago. `blocked` = painel bloqueado até pagar. */
export default function Subscription({ blocked = false, onChange }: { blocked?: boolean; onChange?: () => void }) {
  const [data, setData] = useState<Billing | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [pixCancel,setPixCancel] = useState<"cancel"|"card"|null>(null);
  const pixVersion=useRef(0);
  const cancellingPix=useRef(false);
  const [extra, setExtra] = useState(0);
  const [menu, setMenu] = useState(false);
  const [method,setMethod] = useState<"card"|"pix">("card");
  const [pix,setPix] = useState<Pix|null>(null);

  const load = useCallback(async () => {
    const b = await api<Billing>("/api/painel/billing");
    setData(b);
    if (b.canManage === false) return b;
    if (b.billingMethod==="pix" && (b.pix && ["creating","pending"].includes(b.pix.status) || b.access.reason==="paid")) setMethod("pix");
    setPix(old=>old?.id===b.pix?.id && old?.status===b.pix?.status && old?.code ? old : b.pix);
    const open=b.pix && ["creating","pending"].includes(b.pix.status)?b.pix:null;
    setExtra(open?.extraCouriers??b.plan.extraCouriers);
    setMenu(open?.menuEnabled??b.plan.menuEnabled);
    return b;
  }, []);

  // Na volta do Mercado Pago, consulta a assinatura algumas vezes até a confirmação chegar.
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const back = new URLSearchParams(location.search).get("assinatura") === "retorno";
        if (!back) { await load(); return; }
        history.replaceState(null, "", location.pathname + location.hash);
        setNotice("Confirmando seu pagamento com o Mercado Pago…");
        for (let i = 0; i < 6 && !stop; i++) {
          await api("/api/painel/billing/sync", { body: {} }).catch(() => {});
          const b = await load();
          if (b.subscription?.status === "authorized") { setNotice("Pagamento confirmado. Bem-vindo ao Pitou!"); onChange?.(); return; }
          await new Promise(r => setTimeout(r, 4000));
        }
        if (!stop) setNotice("O Mercado Pago ainda não confirmou. Isso pode levar alguns minutos; use “Já paguei, verificar”.");
      } catch (err) { setError((err as Error).message); }
    })();
    return () => { stop = true; };
  }, [load, onChange]);

  const verifyPix = useCallback(async () => {
    const version=pixVersion.current;
    const r=await api<{pix:Pix|null}>("/api/painel/billing/pix",{body:{action:"verify"}});
    if(version!==pixVersion.current || cancellingPix.current) return r.pix;
    setPix(r.pix);
    if (r.pix?.status==="approved") { await load(); setNotice("Pix confirmado. Seu acesso foi liberado!"); onChange?.(); }
    return r.pix;
  },[load,onChange]);
  useEffect(()=>{
    if (!pix || pix.status!=="pending" || !pix.hasPayment) return;
    let running=false;
    const poll=async()=>{if(running||cancellingPix.current||document.visibilityState!=="visible")return;running=true;try{await verifyPix();}catch{}finally{running=false;}};
    void poll(); const timer=setInterval(poll,8000);
    return ()=>clearInterval(timer);
  },[pix?.id,pix?.status,pix?.hasPayment,verifyPix]);
  async function cancelPix() {
    if(!pix || !pixCancel || cancellingPix.current) return;
    const destination=pixCancel;
    cancellingPix.current=true; pixVersion.current++;
    setBusy(true); setError(""); setNotice("");
    try {
      const r=await api<{pix:Pix}>("/api/painel/billing/pix",{body:{action:"cancel",invoice_id:pix.id}});
      if(!["cancelled","rejected"].includes(r.pix.status)) throw new Error("Cancelamento ainda não confirmado.");
      setPix(r.pix); setPixCancel(null);
      await load();
      setMethod(destination==="card"?"card":"pix");
      setNotice(destination==="card"?"Pix cancelado. Você já pode escolher o cartão de crédito.":"Pix cancelado. Você pode gerar outra cobrança quando quiser.");
      onChange?.();
    } catch(err) {
      setError((err as Error).message);
      await load().catch(()=>{});
    } finally { cancellingPix.current=false; setBusy(false); }
  }
  async function subscribe(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form=new FormData(ev.currentTarget);
    const payer = String(form.get("payer_email") || "");
    if(method==="pix" && cardOpen && !confirmSwitch){
      setConfirmSwitch(true); setError(""); setNotice(""); return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      if(method==="pix"){
        if(cardOpen){
          await api("/api/painel/billing/cancel",{body:{switch_to_pix:true}});
          // Atualiza o status sem perder o plano que o usuário escolheu no formulário.
          await load();
          setExtra(extra); setMenu(menu); setMethod("pix"); setConfirmSwitch(false);
        }
        const r=await api<{pix:Pix}>("/api/painel/billing/pix",{body:{payer_email:payer,document:form.get("document"),extra_couriers:extra,menu_enabled:menu}});
        setPix(r.pix);setBusy(false);
        if(r.pix.status==="approved"){await load();onChange?.();}
        return;
      }
      const r = await api<{ init_point: string }>("/api/painel/billing/subscribe", { body: { payer_email: payer, extra_couriers: extra, menu_enabled: menu } });
      location.assign(r.init_point);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }
  async function verify() {
    setBusy(true); setError(""); setNotice("");
    try {
      if(method==="pix" && pixOpen){const p=await verifyPix();if(p?.status!=="approved")setNotice("Situação do Pix: "+(p?.status==="pending"?"aguardando pagamento":p?.status==="cancelled"||p?.status==="rejected"?"não pago":"aguardando confirmação")+".");return;}
      const r = await api<{ status: string | null }>("/api/painel/billing/sync", { body: {} });
      const b = await load();
      setNotice(r.status === "authorized" ? "Assinatura ativa." : `Situação no Mercado Pago: ${statusText[r.status || ""] || "sem assinatura"}.`);
      if (b.access.active) onChange?.();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/painel/billing/cancel", { body: {} });
      const b = await load();
      setConfirmCancel(false);
      setNotice(b.access.active && b.access.paidUntil ? `Assinatura cancelada. Você continua com acesso até ${day(b.access.paidUntil)}.` : "Assinatura cancelada.");
      onChange?.();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  if (!data) return <div className="pt-card">{error ? <p className="pt-error" role="alert">{error}</p> : <p className="pt-muted">Carregando assinatura…</p>}</div>;

  if (data.canManage === false) return blocked ? <div className="pt-card pt-stack">
    <h2><CreditCard size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Painel pausado</h2>
    <p>A assinatura do Pitou deste estabelecimento não está ativa. Peça ao dono da conta para renovar em <b>Conta e plano</b>.</p>
  </div> : null;

  const { access, subscription: sub, plan } = data;
  const active = sub.status === "authorized";
  const total = Math.round((plan.basePrice + extra * plan.extraCourierPrice + (menu ? plan.menuPrice : 0)) * 100) / 100;
  const pixPaid=data.billingMethod==="pix" && access.reason==="paid";
  const pixOpen=!!pix && ["creating","pending"].includes(pix.status);
  const cardOpen=sub.exists && ["pending","paused","authorized"].includes(sub.status||"");
  const showForm = !active && !pixPaid && access.reason !== "admin" && access.reason !== "exempt";

  return <div className="pt-card pt-stack">
    <h2><CreditCard size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Assinatura</h2>
    {blocked && <p><b>Seu acesso ao painel está pausado.</b> {access.trialEndsAt && !sub.exists ? `O teste grátis terminou em ${day(access.trialEndsAt)}. ` : ""}Assine para continuar usando o Pitou.</p>}
    {access.reason === "admin" && <p className="pt-success">Acesso de administrador: o painel fica liberado sem pagamento.</p>}
    {access.reason === "exempt" && <p className="pt-success">Conta de cortesia: o painel fica liberado sem pagamento.</p>}
    {access.reason === "trial" && <p>Teste grátis até <b>{day(access.trialEndsAt)}</b>. Assine quando quiser para não perder o acesso.</p>}
    {active && <p className="pt-success">Assinatura ativa: <b>{brl(sub.amount)}/mês</b>{access.paidUntil ? `, próxima cobrança em ${day(access.paidUntil)}` : ""}. Pagamento pelo Mercado Pago{sub.payerEmail ? ` (${sub.payerEmail})` : ""}.</p>}
    {pixPaid && <p className="pt-success">Mensalidade Pix paga. Acesso até <b>{day(access.paidUntil)}</b>. A renovação é manual.</p>}
    {!active && sub.status && sub.status !== "pending" && !sub.status.startsWith("pix_") && <p>Assinatura {statusText[sub.status] || sub.status}{access.reason === "paid" && access.paidUntil ? `. Seu acesso continua até ${day(access.paidUntil)}` : ""}.</p>}
    {sub.status === "pending" && <p>Assinatura aguardando a confirmação do Mercado Pago. Se você já pagou, clique em “Já paguei, verificar”.</p>}

    {showForm && <form className="pt-stack" onSubmit={subscribe}>
      <div className="pt-table-wrap"><table className="pt-table"><tbody>
        <tr><td>Plano Pitou (até {plan.includedCouriers} entregadores)</td><td className="pt-num">{brl(plan.basePrice)}</td></tr>
        <tr><td>
          <span style={{ display: "block", marginBottom: 6 }}>Entregadores adicionais</span>
          <span className="pt-row" style={{ gap: 8, flexWrap: "nowrap" }}>
            <button type="button" className="pt-btn pt-btn-light pt-btn-sm" aria-label="Menos um entregador adicional" disabled={busy || pixOpen || extra === 0} onClick={() => setExtra(extra - 1)}>−</button>
            <b>{extra}</b>
            <button type="button" className="pt-btn pt-btn-light pt-btn-sm" aria-label="Mais um entregador adicional" disabled={busy || pixOpen || extra >= 500} onClick={() => setExtra(extra + 1)}>+</button>
            <span className="pt-muted">× {brl(plan.extraCourierPrice)}</span>
          </span>
        </td><td className="pt-num">{brl(extra * plan.extraCourierPrice)}</td></tr>
        <tr><td><label className="pt-row" style={{ gap: 8 }}><input type="checkbox" checked={menu} disabled={pixOpen} onChange={e => setMenu(e.target.checked)} /> Menu Digital Próprio</label></td><td className="pt-num">{brl(menu ? plan.menuPrice : 0)}</td></tr>
        <tr><td><b>Total por mês</b></td><td className="pt-num"><b>{brl(total)}</b></td></tr>
      </tbody></table></div>
      <div className="pt-field"><span>Forma de pagamento</span></div>
      <div className="pt-billing-methods" role="group" aria-label="Forma de pagamento">
        <button type="button" className="pt-choice" aria-pressed={method==="card"} disabled={busy} onClick={()=>{if(pixOpen){setPixCancel("card");return;}setMethod("card");setConfirmSwitch(false);}}><CreditCard size={19}/> Cartão de crédito</button>
        <button type="button" className="pt-choice" aria-pressed={method==="pix"} disabled={busy} onClick={()=>{setMethod("pix");setConfirmSwitch(false);setPixCancel(null);}}><QrCode size={19}/> Pix</button>
      </div>
      {cardOpen && !active && <p className="pt-notice">{method==="pix" ? "Existe uma assinatura por cartão pendente. Ao confirmar a troca, o Pitou verifica e cancela essa cobrança antes de gerar o Pix." : "Verifique ou cancele a assinatura por cartão pendente antes de gerar outra cobrança."}</p>}
      <label className="pt-field"><span>{method==="pix"?"E-mail do pagador":"E-mail da sua conta Mercado Pago"}</span>
        <input name="payer_email" type="email" required maxLength={160} key={pixOpen?pix?.id:"email"} defaultValue={(pixOpen?pix?.payerEmail:null)||sub.payerEmail||data.user.email} readOnly={pixOpen} autoComplete="email" />
        {method==="card" && <small className="pt-muted" style={{ fontWeight: 450 }}>Use o mesmo e-mail com que você entra no Mercado Pago.</small>}
      </label>
      {method==="pix" && !(pix?.status==="pending" && pix.hasPayment) && <label className="pt-field"><span>CPF ou CNPJ do pagador</span><input name="document" inputMode="numeric" autoComplete="off" required maxLength={18} placeholder="CPF ou CNPJ" defaultValue={data.establishment?.document || ""} /><small className="pt-muted">Enviado ao Mercado Pago para gerar a cobrança. Para não digitar sempre, salve em Dados para cobrança.</small></label>}
      {method==="pix" && pix?.status==="pending" && pix.hasPayment && <div className="pt-card pt-stack pt-pix-payment">
        <h3>Pix de {brl(pix.amount)}</h3>
        <p className="pt-muted">Escaneie o QR Code no aplicativo do banco ou copie o código. Válido até {new Date(pix.expiresAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}.</p>
        <PixQr code={pix.code} original={pix.qr} />
        {pix.code && <><input className="pt-input" readOnly value={pix.code} aria-label="Pix Copia e Cola" onFocus={e=>e.currentTarget.select()}/><button type="button" className="pt-btn pt-btn-light" onClick={async()=>{try{await navigator.clipboard.writeText(pix.code!);setNotice("Código Pix copiado.");}catch{setError("Selecione e copie o código no campo acima.");}}}><Copy size={16}/> Copiar código Pix</button></>}
        <p className="pt-small pt-muted">Aguardando confirmação automática do Mercado Pago.</p>
      </div>}
      {pixOpen && method==="pix" && <div className="pt-stack">
        {pixCancel ? <div className="pt-notice pt-stack" role="status">
          <b>{pixCancel==="card"?"Cancelar Pix e trocar para cartão?":"Cancelar esta cobrança Pix?"}</b>
          <span className="pt-small">O Pitou verificará o cancelamento no Mercado Pago. Se o Pix já tiver sido pago, a troca será bloqueada.</span>
          <div className="pt-row">
            <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={cancelPix}>{busy?"Cancelando…":"Confirmar cancelamento"}</button>
            <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={()=>setPixCancel(null)}>Voltar</button>
          </div>
        </div> : <div className="pt-row">
          <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={()=>setPixCancel("card")}><CreditCard size={16}/> Usar cartão de crédito</button>
          <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={()=>setPixCancel("cancel")}>Cancelar transação Pix</button>
        </div>}
      </div>}
      {data.paymentsMode === "test" && <p className="pt-small pt-muted">Pagamento em modo de teste: use os dados de teste do Mercado Pago. Nenhuma cobrança real é feita.</p>}
      {!data.paymentsConfigured && <p className="pt-error">O pagamento ainda não foi configurado no servidor. Fale com a equipe Pitou.</p>}
      {method==="pix" && cardOpen && confirmSwitch && <div className="pt-notice pt-stack" role="status">
        <p><b>Confirmar troca para Pix?</b></p>
        <p className="pt-small">A assinatura por cartão pendente será cancelada no Mercado Pago. Se um pagamento já tiver sido confirmado, a troca será bloqueada para evitar uma segunda cobrança.</p>
        <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={()=>setConfirmSwitch(false)}>Voltar</button>
      </div>}
      {!(method==="pix" && pix?.status==="pending" && pix.hasPayment) && <button className="pt-btn" disabled={busy || !data.paymentsConfigured || (method==="card" && cardOpen)}>{busy?"Processando…":method==="pix"?cardOpen && confirmSwitch?`Confirmar troca e gerar Pix de ${brl(total)}`:`Gerar Pix de ${brl(total)}`:`Assinar por ${brl(total)}/mês`}</button>}
      <p className="pt-small pt-muted">{method==="pix"?"Pagamento mensal manual pelo Mercado Pago. Sem cobrança automática: renove ao final do período.":"Cobrança mensal recorrente no cartão pelo Mercado Pago. Sem fidelidade: cancele quando quiser e use até o fim do mês pago."}</p>
    </form>}

    <div className="pt-row">
      {(sub.exists || pixOpen) && <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={verify}>Já paguei, verificar</button>}
      {cardOpen && !confirmCancel && <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={() => setConfirmCancel(true)}>{active?"Cancelar assinatura":"Cancelar cobrança por cartão"}</button>}
      {cardOpen && !active && method==="card" && <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={()=>{setMethod("pix");setConfirmSwitch(false);}}><QrCode size={16}/> Usar Pix</button>}
      {cardOpen && confirmCancel && <>
        <span className="pt-small">Cancelar a cobrança mensal? Você usa até o fim do mês pago.</span>
        <button type="button" className="pt-btn pt-btn-danger pt-btn-sm" disabled={busy} onClick={cancel}>Sim, cancelar</button>
        <button type="button" className="pt-btn pt-btn-light pt-btn-sm" disabled={busy} onClick={() => setConfirmCancel(false)}>Voltar</button>
      </>}
    </div>
    {notice && <p className="pt-success" role="status">{notice}</p>}
    {error && <p className="pt-error" role="alert">{error}</p>}
  </div>;
}
