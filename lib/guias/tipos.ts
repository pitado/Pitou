// Estrutura dos "Guias para estabelecimentos".
// Cada guia é um arquivo em lib/guias/conteudo/ e entra no índice de lib/guias/index.ts.
// O texto aceita duas marcações simples: **negrito** e [texto do link](/guias/outro-guia).

export type Figura = {
  /** Caminho em public/ (ex.: /guias/quadro-de-pedidos.webp). */
  src: string;
  alt: string;
  legenda: string;
  largura: number;
  altura: number;
  /** Print de celular: aparece mais estreito, centralizado. */
  celular?: boolean;
};

export type Bloco =
  | { t: "p"; texto: string }
  | { t: "h3"; texto: string }
  | { t: "lista"; itens: string[]; numerada?: boolean }
  | { t: "tabela"; legenda: string; cabecalho: string[]; linhas: string[][] }
  | { t: "dica"; titulo: string; texto: string }
  | { t: "figura"; figura: Figura }
  /** Quadro discreto que mostra como o Pitou resolve aquele ponto, com um convite para a demonstração. */
  | { t: "pitou"; titulo: string; texto: string; acao?: "demo" | "conta" }
  /** Ferramentas interativas que só existem em alguns guias. */
  | { t: "calculadora"; tipo: "taxa-de-entrega" | "ifood-ou-proprio" };

export type Secao = { id: string; titulo: string; blocos: Bloco[] };

export type Guia = {
  /** Endereço: /guias/<slug>. Não mude depois de publicado (o Google já terá indexado). */
  slug: string;
  /** Título exibido na página (H1). */
  titulo: string;
  /** Título para o Google (até ~60 caracteres; o " · Pitou" é acrescentado pelo layout). */
  tituloSeo: string;
  /** Meta description: até ~155 caracteres, respondendo a busca. */
  descricao: string;
  /** Busca principal que a página responde e variações próximas (uso interno e na lista de palavras-chave do PR). */
  palavraChave: string;
  variacoes: string[];
  categoria: "Operação" | "Custos e preços" | "Equipe" | "Vendas e fidelização";
  /** Datas no formato AAAA-MM-DD. */
  publicadoEm: string;
  atualizadoEm: string;
  /** Primeiro parágrafo, direto ao ponto. */
  resumo: string;
  /** "Em poucas palavras": a resposta curta em tópicos, logo no início. */
  pontos: string[];
  capa: Figura;
  secoes: Secao[];
  perguntas: { q: string; a: string }[];
  /** Slugs de guias relacionados (links internos no fim da página). */
  relacionados: string[];
};
