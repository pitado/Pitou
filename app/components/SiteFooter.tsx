import PitouLogo from "./PitouLogo";

/** Rodapé das páginas públicas (início e guias). `inicio` é "" na própria página inicial e "/" nas demais. */
export default function SiteFooter({ inicio = "/" }: { inicio?: "" | "/" }) {
  return <footer className="lp-wrap lp-footer">
    <div className="lp-footer-brand">
      <PitouLogo size={34} />
      <p>Gestão e acompanhamento de entregas para o seu estabelecimento.</p>
    </div>
    <nav aria-label="Produto"><b>Produto</b><a href={`${inicio}#como-funciona`}>Como funciona</a><a href={`${inicio}#recursos`}>Recursos</a><a href={`${inicio}#seguranca`}>Segurança</a><a href={`${inicio}#precos`}>Preços</a></nav>
    <nav aria-label="Conteúdo"><b>Conteúdo</b><a href="/guias">Guias para estabelecimentos</a></nav>
    <nav aria-label="Conta"><b>Conta</b><a href="/entrar">Entrar</a><a href="/entrar?criar">Criar conta</a><a href="/demo">Demonstração</a></nav>
    <nav aria-label="Legal"><b>Legal</b><a href="/privacidade">Política de privacidade</a></nav>
    <div className="lp-footer-bottom"><span>© {new Date().getFullYear()} Pitou</span><span>pitou.com.br</span></div>
  </footer>;
}
