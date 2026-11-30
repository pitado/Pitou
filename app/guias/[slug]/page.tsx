import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, Lightbulb } from "lucide-react";
import { guiaPorSlug, guias, minutosDeLeitura, palavras, type Bloco, type Figura } from "../../../lib/guias";
import { dataPorExtenso } from "../../../lib/guias/datas";
import { jsonLd, siteName, siteUrl } from "../../../lib/seo";
import { pricing } from "../../pricing";
import Texto, { textoPuro } from "../Texto";
import { CalculadoraCanal, CalculadoraTaxa } from "../Calculadoras";
import Art from "../../components/Art";

// Guias são estáticos: gerados no build, e qualquer outro endereço em /guias/* vira 404.
export const dynamicParams = false;
export function generateStaticParams() {
  return guias.map(g => ({ slug: g.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guia = guiaPorSlug((await params).slug);
  if (!guia) return {};
  const url = `/guias/${guia.slug}`;
  const og = { url: `/img/guias/og/${guia.slug}.png`, width: 1200, height: 630, alt: guia.titulo };
  return {
    title: guia.tituloSeo,
    description: guia.descricao,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      siteName,
      locale: "pt_BR",
      title: guia.titulo,
      description: guia.descricao,
      publishedTime: guia.publicadoEm,
      modifiedTime: guia.atualizadoEm,
      section: guia.categoria,
      images: [og],
    },
    twitter: { card: "summary_large_image", title: guia.titulo, description: guia.descricao, images: [og.url] },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  };
}

function Imagem({ figura, prioridade = false }: { figura: Figura; prioridade?: boolean }) {
  return <figure className={"gd-figure" + (figura.celular ? " gd-figure-phone" : "")}>
    <img src={figura.src} alt={figura.alt} width={figura.largura} height={figura.altura}
      loading={prioridade ? "eager" : "lazy"} decoding="async" {...(prioridade ? { fetchPriority: "high" as const } : {})} />
    <figcaption>{figura.legenda}</figcaption>
  </figure>;
}

function Blocos({ blocos }: { blocos: Bloco[] }) {
  return <>{blocos.map((b, i) => {
    switch (b.t) {
      case "p": return <p key={i}><Texto>{b.texto}</Texto></p>;
      case "h3": return <h3 key={i}>{b.texto}</h3>;
      case "lista": {
        const itens = b.itens.map((item, j) => <li key={j}><Texto>{item}</Texto></li>);
        return b.numerada ? <ol key={i}>{itens}</ol> : <ul key={i}>{itens}</ul>;
      }
      case "tabela": return <div key={i} className="gd-table-wrap" role="region" aria-label={b.legenda} tabIndex={0}>
        <table className="gd-table">
          <caption>{b.legenda}</caption>
          <thead><tr>{b.cabecalho.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{b.linhas.map((linha, j) => <tr key={j}>{linha.map((c, k) => k === 0 ? <th key={k} scope="row"><Texto>{c}</Texto></th> : <td key={k}><Texto>{c}</Texto></td>)}</tr>)}</tbody>
        </table>
      </div>;
      case "dica": return <aside key={i} className="gd-tip"><p className="gd-tip-title"><Lightbulb size={17} aria-hidden="true" /> {b.titulo}</p><p><Texto>{b.texto}</Texto></p></aside>;
      case "figura": return <Imagem key={i} figura={b.figura} />;
      case "pitou": return <aside key={i} className="gd-pitou" aria-label="Sobre o Pitou">
        <p className="gd-pitou-title">{b.titulo}</p>
        <p>{b.texto}</p>
        <div className="gd-pitou-actions">
          {b.acao === "conta"
            ? <a className="lp-btn lp-btn-ink lp-btn-sm" href="/entrar?criar">Criar conta <ArrowRight size={17} aria-hidden="true" /></a>
            : <a className="lp-btn lp-btn-ink lp-btn-sm" href="/demo">Ver a demonstração <ArrowRight size={17} aria-hidden="true" /></a>}
          <a className="gd-pitou-link" href="/#recursos">Conhecer os recursos</a>
        </div>
      </aside>;
      case "calculadora": return b.tipo === "taxa-de-entrega" ? <CalculadoraTaxa key={i} /> : <CalculadoraCanal key={i} mensalidadePitou={pricing.base} />;
    }
  })}</>;
}

export default async function GuiaPage({ params }: Props) {
  const guia = guiaPorSlug((await params).slug);
  if (!guia) notFound();
  const url = `${siteUrl}/guias/${guia.slug}`;
  const relacionados = guia.relacionados.map(guiaPorSlug).filter((g): g is NonNullable<typeof g> => Boolean(g));

  const dados = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#artigo`,
        headline: guia.titulo,
        description: guia.descricao,
        image: [`${siteUrl}/img/guias/og/${guia.slug}.png`, `${siteUrl}${guia.capa.src}`],
        datePublished: guia.publicadoEm,
        dateModified: guia.atualizadoEm,
        inLanguage: "pt-BR",
        articleSection: guia.categoria,
        wordCount: palavras(guia),
        keywords: [guia.palavraChave, ...guia.variacoes].join(", "),
        author: { "@type": "Organization", "@id": `${siteUrl}/#organizacao`, name: siteName, url: siteUrl },
        publisher: { "@type": "Organization", "@id": `${siteUrl}/#organizacao`, name: siteName, url: siteUrl, logo: { "@type": "ImageObject", url: `${siteUrl}/logo.png` } },
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        isPartOf: { "@type": "CollectionPage", "@id": `${siteUrl}/guias#colecao` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Início", item: `${siteUrl}/` },
          { "@type": "ListItem", position: 2, name: "Guias para estabelecimentos", item: `${siteUrl}/guias` },
          { "@type": "ListItem", position: 3, name: guia.titulo, item: url },
        ],
      },
      ...(guia.perguntas.length ? [{
        "@type": "FAQPage",
        mainEntity: guia.perguntas.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: textoPuro(f.a) } })),
      }] : []),
    ],
  };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(dados)} />
    <article className="lp-wrap gd-article">
      <nav className="gd-crumbs" aria-label="Você está em">
        <ol><li><a href="/">Início</a></li><li><a href="/guias">Guias para estabelecimentos</a></li><li aria-current="page">{guia.titulo}</li></ol>
      </nav>

      <header className="gd-head">
        <p className="gd-chip">{guia.categoria}</p>
        <h1>{guia.titulo}</h1>
        <p className="gd-lead">{guia.resumo}</p>
        <p className="gd-meta">
          <span>Por equipe Pitou</span>
          <span>Atualizado em <time dateTime={guia.atualizadoEm}>{dataPorExtenso(guia.atualizadoEm)}</time></span>
          <span>{minutosDeLeitura(guia)} min de leitura</span>
        </p>
      </header>

      <Imagem figura={guia.capa} prioridade />

      <section className="gd-summary" aria-labelledby="em-poucas-palavras">
        <h2 id="em-poucas-palavras">Em poucas palavras</h2>
        <ul>{guia.pontos.map(p => <li key={p}><Texto>{p}</Texto></li>)}</ul>
      </section>

      <nav className="gd-toc" aria-labelledby="neste-guia">
        <h2 id="neste-guia">Neste guia</h2>
        <ol>{guia.secoes.map(s => <li key={s.id}><a href={`#${s.id}`}>{s.titulo}</a></li>)}{guia.perguntas.length > 0 && <li><a href="#perguntas">Perguntas frequentes</a></li>}</ol>
      </nav>

      <div className="gd-body">
        {guia.secoes.map(s => <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`}>
          <h2 id={`${s.id}-t`}>{s.titulo}</h2>
          <Blocos blocos={s.blocos} />
        </section>)}

        {guia.perguntas.length > 0 && <section id="perguntas" aria-labelledby="perguntas-t" className="gd-faq">
          <h2 id="perguntas-t">Perguntas frequentes</h2>
          {guia.perguntas.map(f => <details key={f.q}><summary>{f.q}</summary><p><Texto>{f.a}</Texto></p></details>)}
        </section>}
      </div>

      <section className="gd-cta" aria-labelledby="cta-t">
        <div>
          <h2 id="cta-t">Veja um pedido do começo ao fim</h2>
          <p>A demonstração do Pitou simula uma entrega nas telas do estabelecimento, do entregador e do cliente. Não precisa de cadastro.</p>
          <div className="gd-cta-actions">
            <a className="lp-btn lp-btn-ink" href="/demo">Abrir demonstração <ArrowRight size={19} aria-hidden="true" /></a>
            <a className="gd-cta-link" href="/#precos">Planos a partir de R$ {pricing.base}/mês</a>
          </div>
        </div>
        <Art name="pacotes" className="gd-cta-art" label={false} />
      </section>

      {relacionados.length > 0 && <section className="gd-related" aria-labelledby="relacionados-t">
        <h2 id="relacionados-t">Continue lendo</h2>
        <ul className="gd-cards">{relacionados.map(r => <li key={r.slug}>
          <a className="gd-card" href={`/guias/${r.slug}`}>
            <span className="gd-chip">{r.categoria}</span>
            <b>{r.titulo}</b>
            <span className="gd-card-desc">{r.descricao}</span>
            <span className="gd-card-more">Ler guia <ArrowRight size={16} aria-hidden="true" /></span>
          </a>
        </li>)}</ul>
      </section>}
    </article>
  </>;
}
