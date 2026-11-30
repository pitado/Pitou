// Índice dos "Guias para estabelecimentos" (/guias).
// Para publicar um guia novo: crie o arquivo em lib/guias/conteudo/, importe aqui e acrescente na lista.
// A página, o sitemap, os dados estruturados e os links do índice saem daqui automaticamente.
// `npm run test:guias` confere slugs, links internos, imagens e tamanhos de título e descrição.

import type { Guia } from "./tipos";
import organizarHamburgueria from "./conteudo/organizar-entregas-hamburgueria";
import taxaDeEntrega from "./conteudo/calcular-taxa-de-entrega";
import rastrearMotoboy from "./conteudo/rastrear-motoboy";
import proprioOuIfood from "./conteudo/delivery-proprio-ou-ifood";
import reduzirCustos from "./conteudo/reduzir-custos-delivery";
import gerenciarEntregadores from "./conteudo/gerenciar-entregadores";
import cashback from "./conteudo/cashback-restaurantes";
import cardapioDigital from "./conteudo/criar-cardapio-digital";

export type { Guia, Bloco, Secao, Figura } from "./tipos";

/** Ordem em que aparecem no índice. */
export const guias: Guia[] = [
  organizarHamburgueria,
  taxaDeEntrega,
  rastrearMotoboy,
  proprioOuIfood,
  reduzirCustos,
  gerenciarEntregadores,
  cashback,
  cardapioDigital,
];

export const categorias = ["Operação", "Custos e preços", "Equipe", "Vendas e fidelização"] as const;

export function guiaPorSlug(slug: string): Guia | undefined {
  return guias.find(g => g.slug === slug);
}

/** Data mais recente entre os guias, usada no índice e no sitemap. */
export function ultimaAtualizacao(): string {
  return guias.map(g => g.atualizadoEm).sort().at(-1) ?? "2026-11-29";
}

/** Texto corrido de um guia (para contar palavras e estimar o tempo de leitura). */
export function textoDoGuia(guia: Guia): string {
  const partes: string[] = [guia.resumo, ...guia.pontos];
  for (const secao of guia.secoes) {
    partes.push(secao.titulo);
    for (const b of secao.blocos) {
      if (b.t === "p" || b.t === "h3") partes.push(b.texto);
      else if (b.t === "lista") partes.push(...b.itens);
      else if (b.t === "tabela") partes.push(...b.cabecalho, ...b.linhas.flat());
      else if (b.t === "dica" || b.t === "pitou") partes.push(b.titulo, b.texto);
    }
  }
  for (const f of guia.perguntas) partes.push(f.q, f.a);
  return partes.join(" ").replace(/\*\*|\[|\]\([^)]*\)/g, "");
}

export function palavras(guia: Guia): number {
  return textoDoGuia(guia).split(/\s+/).filter(Boolean).length;
}

/** Minutos de leitura, a ~200 palavras por minuto. */
export function minutosDeLeitura(guia: Guia): number {
  return Math.max(1, Math.round(palavras(guia) / 200));
}
