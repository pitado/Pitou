import type { ReactNode } from "react";
import PitouLogo from "../components/PitouLogo";
import SiteFooter from "../components/SiteFooter";
import "../landing.css";
import "./guias.css";

// Moldura dos "Guias para estabelecimentos": mesmo cabeçalho e rodapé da página inicial.
export default function GuiasLayout({ children }: { children: ReactNode }) {
  return <div className="lp gd">
    <a className="gd-skip" href="#conteudo">Pular para o conteúdo</a>
    <div className="lp-header-wrap">
      <header className="lp-header lp-wrap">
        <a className="lp-logo" href="/" aria-label="Pitou, página inicial"><PitouLogo size={36} /></a>
        <nav aria-label="Seções">
          <a href="/guias">Guias</a>
          <a href="/#como-funciona">Como funciona</a>
          <a href="/#recursos">Recursos</a>
          <a href="/#precos">Preços</a>
        </nav>
        <div className="lp-header-actions">
          <a className="lp-header-login" href="/entrar">Entrar</a>
          <a className="lp-btn lp-btn-lime lp-btn-sm" href="/demo">Ver demonstração</a>
        </div>
      </header>
    </div>
    <main id="conteudo">{children}</main>
    <SiteFooter />
  </div>;
}
