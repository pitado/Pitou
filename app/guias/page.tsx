import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { categorias, guias, minutosDeLeitura, ultimaAtualizacao } from "../../lib/guias";
import { jsonLd, siteName, siteUrl } from "../../lib/seo";

const titulo = "Guias para estabelecimentos: delivery e entregas";
const descricao = "Guias práticos para restaurantes, lanchonetes e pizzarias: taxa de entrega, motoboys, delivery próprio ou iFood, cashback, cardápio digital e redução de custos.";

export const metadata: Metadata = {
  title: titulo,
  description: descricao,
  alternates: { canonical: "/guias" },
  openGraph: {
    type: "website",
    url: "/guias",
    siteName,
    locale: "pt_BR",
    title: "Guias para estabelecimentos · Pitou",
    description: descricao,
    images: [{ url: "/img/guias/og/guias.png", width: 1200, height: 630, alt: "Guias para estabelecimentos · Pitou" }],
  },
  twitter: { card: "summary_large_image", title: "Guias para estabelecimentos · Pitou", description: descricao, images: ["/img/guias/og/guias.png"] },
};

export default function GuiasPage() {
  const dados = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${siteUrl}/guias#colecao`,
        name: "Guias para estabelecimentos",
        description: descricao,
        url: `${siteUrl}/guias`,
        inLanguage: "pt-BR",
        dateModified: ultimaAtualizacao(),
        isPartOf: { "@type": "WebSite", "@id": `${siteUrl}/#site` },
        publisher: { "@id": `${siteUrl}/#organizacao` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: guias.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: `${siteUrl}/guias/${g.slug}`, name: g.titulo })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${siteUrl}/` },
          { "@type": "ListItem", position: 2, name: "Guias para estabelecimentos", item: `${siteUrl}/guias` },
        ],
      },
    ],
  };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(dados)} />
    <div className="lp-wrap gd-index">
      <nav className="gd-crumbs" aria-label="Você está em">
        <ol><li><a href="/">Início</a></li><li aria-current="page">Guias para estabelecimentos</li></ol>
      </nav>
      <header className="gd-head gd-index-head">
        <h1>Guias para estabelecimentos</h1>
        <p className="gd-lead">Conteúdo prático para quem cuida do delivery de um restaurante, lanchonete, pizzaria ou mercado de bairro: organizar entregas, calcular taxas, gerenciar entregadores e trazer o cliente de volta.</p>
      </header>

      {categorias.map(cat => {
        const lista = guias.filter(g => g.categoria === cat);
        if (!lista.length) return null;
        const id = cat.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "-");
        return <section key={cat} className="gd-group" aria-labelledby={id}>
          <h2 id={id}>{cat}</h2>
          <ul className="gd-cards">{lista.map(g => <li key={g.slug}>
            <a className="gd-card" href={`/guias/${g.slug}`}>
              <b>{g.titulo}</b>
              <span className="gd-card-desc">{g.descricao}</span>
              <span className="gd-card-more">{minutosDeLeitura(g)} min de leitura <ArrowRight size={16} aria-hidden="true" /></span>
            </a>
          </li>)}</ul>
        </section>;
      })}

      <section className="gd-cta gd-cta-slim" aria-labelledby="cta-t">
        <div>
          <h2 id="cta-t">Quer ver isso funcionando?</h2>
          <p>O Pitou organiza pedidos, entregadores próprios, rastreamento e cashback num só painel. Experimente a demonstração sem cadastro.</p>
          <div className="gd-cta-actions">
            <a className="lp-btn lp-btn-ink" href="/demo">Abrir demonstração <ArrowRight size={19} aria-hidden="true" /></a>
            <a className="gd-cta-link" href="/">Conhecer o Pitou</a>
          </div>
        </div>
      </section>
    </div>
  </>;
}
