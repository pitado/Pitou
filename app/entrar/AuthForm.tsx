"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Bike, Check, Gift, Plus, ShieldCheck, Store } from "lucide-react";
import { useInApp } from "../components/nativeApp";
import { trackAccountEvent } from "../components/PitouAnalytics";
import Art from "../components/Art";
import PitouLogo from "../components/PitouLogo";
import { api } from "../components/client";
import { pricing } from "../pricing";

type Mode = "login" | "signup";

export default function AuthForm({ initialMode }: { initialMode: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteRequired, setInviteRequired] = useState(false);
  const inApp = useInApp();
  const [who, setWho] = useState<"loja" | "entregador">("loja");
  useEffect(() => { if (new URLSearchParams(location.search).has("entregador")) setWho("entregador"); }, []);

  async function courierLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await api<{ token: string }>("/api/courier/login", { body: Object.fromEntries(new FormData(e.currentTarget)) });
      location.replace("/entregador/" + r.token);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  useEffect(() => {
    // Já logado como estabelecimento: vai para o painel (menos quando o entregador quer entrar no mesmo celular).
    if (!new URLSearchParams(location.search).has("entregador")) api<{ user?: unknown }>("/api/auth/me").then(() => location.replace("/painel")).catch(() => {});
    api<{ inviteRequired: boolean }>("/api/auth/signup").then(r => setInviteRequired(r.inviteRequired)).catch(() => {});
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(mode === "login" ? "/api/auth/login" : "/api/auth/signup", { body: data });
      await trackAccountEvent(mode === "login" ? "login" : "sign_up");
      location.assign("/painel");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }


  // Dentro do app Android: só a tela de entrar, com cara de app (sem página inicial nem propaganda).
  if (inApp) return <main className="pt pt-applogin">
    <div className="pt-applogin-head">
      <span className="pt-applogin-logo"><PitouLogo size={44} symbolOnly /></span>
      <h1>{who === "entregador" ? "Entrar como entregador" : mode === "login" ? "Bem-vindo ao Pitou" : "Criar sua conta"}</h1>
      <p>{who === "entregador" ? "Use o telefone que o estabelecimento cadastrou e o código de 6 dígitos que ele te mandou." : mode === "login" ? "Entre com o e-mail e a senha do seu estabelecimento." : `Teste grátis. Depois, R$ ${pricing.base}/mês.`}</p>
    </div>
    {mode === "login" && <div className="pt-applogin-who" role="tablist" aria-label="Quem está entrando">
      <button type="button" role="tab" aria-selected={who === "loja"} onClick={() => { setWho("loja"); setError(""); }}><Store size={18} aria-hidden="true" /> Sou estabelecimento</button>
      <button type="button" role="tab" aria-selected={who === "entregador"} onClick={() => { setWho("entregador"); setError(""); }}><Bike size={18} aria-hidden="true" /> Sou entregador</button>
    </div>}
    {who === "entregador" ? <form className="pt-applogin-form" onSubmit={courierLogin} key="entregador">
      <label className="pt-field"><span>Seu telefone (WhatsApp)</span><input name="phone" required inputMode="tel" autoComplete="tel" placeholder="(44) 99999-0000" /></label>
      <label className="pt-field"><span>Código de acesso</span><input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="000 000" className="pt-applogin-code" /></label>
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block pt-applogin-submit" disabled={busy}>{busy ? "Aguarde…" : "Entrar"}</button>
      <p className="pt-applogin-hint">Não tem código? Peça ao estabelecimento: em Entregadores, ele toca em <b>Código para o app</b>.</p>
    </form> : <form className="pt-applogin-form" onSubmit={submit} key={mode}>
      {mode === "signup" && <>
        <label className="pt-field"><span>Seu nome</span><input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>
        <label className="pt-field"><span>Nome do estabelecimento</span><input name="restaurant" required minLength={2} maxLength={90} autoComplete="organization" /></label>
        <label className="pt-field"><span>Telefone / WhatsApp</span><input name="phone" inputMode="tel" autoComplete="tel" placeholder="(44) 99999-0000" /></label>
      </>}
      <label className="pt-field"><span>E-mail</span><input name="email" type="email" required autoComplete="email" inputMode="email" maxLength={160} placeholder="voce@exemplo.com" /></label>
      <label className="pt-field"><span>Senha</span><input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "signup" ? "Pelo menos 8 caracteres" : "Sua senha"} /></label>
      {mode === "signup" && inviteRequired && <label className="pt-field"><span>Código de convite</span><input name="invite" required autoComplete="off" /></label>}
      {mode === "login" && <a className="pt-applogin-forgot" href="/recuperar-senha">Esqueci minha senha</a>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block pt-applogin-submit" disabled={busy}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
    </form>}
    <div className="pt-applogin-foot">
      {who === "entregador" ? null : mode === "login"
        ? <button type="button" onClick={() => { setMode("signup"); setError(""); }}>Ainda não usa o Pitou? <b>Criar conta</b></button>
        : <button type="button" onClick={() => { setMode("login"); setError(""); }}>Já tem conta? <b>Entrar</b></button>}
    </div>
  </main>;

  return <main className="pt pt-auth">
    <div className="pt-auth-side">
      <a className="pt-auth-brand" href="/" aria-label="Pitou, página inicial"><PitouLogo size={40} symbolOnly /></a>
      <div className="pt-auth-center"><div className="pt-auth-card">
        <div className="pt-seg" role="group" aria-label="Escolha">
          <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>Entrar</button>
          <button type="button" aria-pressed={mode === "signup"} onClick={() => { setMode("signup"); setError(""); }}>Criar conta</button>
        </div>
        <div>
          <h1>{mode === "login" ? "Entre na sua conta" : "Comece a usar o Pitou"}</h1>
          <p className="pt-muted" style={{ marginTop: 10, fontSize: 17 }}>
            {mode === "login" ? "Acompanhe pedidos e entregadores no painel do seu estabelecimento." : `Plano único de R$ ${pricing.base}/mês com até ${pricing.includedCouriers} entregadores. Sem fidelidade.`}
          </p>
        </div>
        {mode === "signup" && <div className="pt-hero-card pt-plan-mini" aria-hidden="true">
          <span className="pt-hero-kicker">Plano único</span>
          <h1>R$ {pricing.base}<small style={{ fontSize: 15, letterSpacing: 0 }}>/mês</small></h1>
          <small>até {pricing.includedCouriers} entregadores, sem fidelidade</small>
          <Art name="joinha" label={false} />
        </div>}
        <form className="pt-stack" onSubmit={submit} key={mode}>
          {mode === "signup" && <>
            <label className="pt-field"><span>Seu nome</span><input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>
            <label className="pt-field"><span>Nome do estabelecimento</span><input name="restaurant" required minLength={2} maxLength={90} autoComplete="organization" /></label>
            <label className="pt-field"><span>Telefone / WhatsApp</span><input name="phone" inputMode="tel" autoComplete="tel" placeholder="(44) 99999-0000" /></label>
          </>}
          <label className="pt-field"><span>E-mail</span><input name="email" type="email" required autoComplete="email" maxLength={160} /></label>
          <label className="pt-field"><span>Senha</span><input name="password" type="password" required minLength={mode === "signup" ? 8 : 1} autoComplete={mode === "login" ? "current-password" : "new-password"} />
            {mode === "signup" && <small className="pt-muted" style={{ fontWeight: 450 }}>Pelo menos 8 caracteres.</small>}
          </label>
          {mode === "login" && <a href="/recuperar-senha" style={{ alignSelf: "flex-end", fontWeight: 600, textDecoration: "underline", padding: "6px 0" }}>Esqueci minha senha</a>}
          {mode === "signup" && inviteRequired && <label className="pt-field"><span>Código de convite</span><input name="invite" required autoComplete="off" /></label>}
          {error && <p className="pt-error" role="alert">{error}</p>}
          <button className="pt-btn pt-btn-block" disabled={busy}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
        </form>
        <p className="pt-auth-links"><a href="/demo">Ver demonstração</a><a href="/">Voltar para a página inicial</a></p>
      </div></div>
    </div>
    <aside className="pt-auth-art" aria-label="Sobre o Pitou">
      <svg className="pt-auth-rings" viewBox="0 0 700 868" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#0B1208" strokeOpacity=".08" strokeWidth="2"><circle cx="520" cy="470" r="190" /><circle cx="520" cy="470" r="320" /><circle cx="520" cy="470" r="450" /></g></svg>
      <div className="pt-auth-art-copy">
        <span className="pt-auth-kicker">{mode === "login" ? "Painel do estabelecimento" : `Plano único · R$ ${pricing.base}/mês`}</span>
        <h2>{mode === "login" ? "Suas entregas sob controle, do pedido à porta." : "Seu painel de entregas pronto em minutos."}</h2>
        <ul>
          {["Entregadores e pedidos em um só painel", "Cliente acompanha sem instalar aplicativo", "Cashback que traz o cliente de volta"].map(item => <li key={item}><span><Check size={13} strokeWidth={3} /></span>{item}</li>)}
        </ul>
      </div>
      <div className="pt-auth-stage">
        <Art name="caixas" label={false} />
      </div>
      <div className="pt-auth-device-wrap" aria-hidden="true">
        <div className="pt-device">
          <div className="pt-device-top"><PitouLogo size={18} /><span className="pt-device-live">Ao vivo</span></div>
          <div className="pt-device-title"><small>Hoje</small><b>32 pedidos</b></div>
          <div className="pt-device-route">
            <svg viewBox="0 0 220 92" preserveAspectRatio="none"><path d="M14 80 L14 56 L70 56 L70 30 L150 30 L150 14 L206 14" fill="none" stroke="#0B1208" strokeOpacity=".2" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /><path d="M14 80 L14 56 L70 56 L70 30 L118 30" fill="none" stroke="#0B1208" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>
            <i className="pt-device-pin pt-device-pin-a" /><i className="pt-device-pin pt-device-pin-b" /><span><small>Lucas · #1042</small><b>8 min</b></span>
          </div>
          <ul className="pt-device-orders">
            <li data-s="rota"><i>J</i><span><b>Juliana</b><small>#1042 · 2,3 km</small></span><em>Em rota</em></li>
            <li data-s="ok"><i>M</i><span><b>Marcos</b><small>#1041 · código ok</small></span><em>Entregue</em></li>
            <li data-s="prep"><i>A</i><span><b>Ana</b><small>#1043 · R$ 52,90</small></span><em>Preparo</em></li>
          </ul>
          <div className="pt-device-cta">Novo pedido <span><Plus size={14} strokeWidth={3} /></span></div>
        </div>
        <div className="pt-auth-float pt-auth-float-code"><i><ShieldCheck size={18} /></i><span><b>Entrega confirmada</b><small>Código 4821 conferido</small></span></div>
        <div className="pt-auth-float pt-auth-float-cash"><i><Gift size={16} /></i><span><b>+ R$ 3,45</b><small>cashback para Juliana</small></span></div>
      </div>
    </aside>
  </main>;
}
