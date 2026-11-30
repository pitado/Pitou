"use client";
import { useEffect,useState,type FormEvent } from "react";
import PitouLogo from "../components/PitouLogo";
import { api } from "../components/client";

export default function ResetForm(){
  const [token,setToken]=useState("");
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [done,setDone]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const value=new URLSearchParams(location.hash.slice(1)).get("token")||"";
    setToken(value);
    if(location.hash) history.replaceState(null,"",location.pathname);
    setReady(true);
  },[]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault(); setError("");
    const data=Object.fromEntries(new FormData(e.currentTarget));
    if(token && data.password!==data.confirm){setError("As senhas não coincidem.");return;}
    setBusy(true);
    try{
      if(token){
        await api("/api/auth/reset-password",{body:{token,password:data.password}});
        setMessage("Senha redefinida com sucesso. Entre com sua nova senha.");
      }else{
        const r=await api<{message:string}>("/api/auth/forgot-password",{body:{email:data.email}});
        setMessage(r.message);
      }
      setDone(true);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <main className="pt pt-auth" style={{display:"block",minHeight:"100dvh"}}>
    <div className="pt-auth-side" style={{maxWidth:560,margin:"0 auto"}}>
      <a className="pt-auth-brand" href="/" aria-label="Pitou, página inicial"><PitouLogo size={40} symbolOnly /></a>
      <div className="pt-auth-center"><div className="pt-auth-card">
        <h1>{token?"Crie uma nova senha":"Recupere sua senha"}</h1>
        <p className="pt-muted">{token?"Escolha uma senha de pelo menos 8 caracteres.":"Informe o e-mail da sua conta para receber um link de recuperação."}</p>
        {done?<p role="status">{message}</p>:ready&&<form className="pt-stack" onSubmit={submit}>
          {token?<><label className="pt-field"><span>Nova senha</span><input name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password"/></label>
          <label className="pt-field"><span>Confirme a nova senha</span><input name="confirm" type="password" required minLength={8} maxLength={200} autoComplete="new-password"/></label></>:<label className="pt-field"><span>E-mail</span><input name="email" type="email" maxLength={160} required autoComplete="email"/></label>}
          {error&&<p className="pt-error" role="alert">{error}</p>}
          <button className="pt-btn pt-btn-block" disabled={busy}>{busy?"Aguarde…":token?"Redefinir senha":"Enviar link de recuperação"}</button>
        </form>}
        <p className="pt-auth-links"><a href="/entrar">Voltar para entrar</a>{token&&!done&&<a href="/recuperar-senha">Solicitar novo link</a>}</p>
      </div></div>
    </div>
  </main>;
}
