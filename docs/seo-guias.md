# SEO e Guias para estabelecimentos

Objetivo: fazer o Pitou aparecer no Google para donos de restaurantes, lanchonetes, pizzarias e mercados que pesquisam problemas de delivery, mesmo sem conhecer a marca. Sem anúncios, sem backlinks comprados, seguindo as diretrizes do Google Search Central (conteúdo útil, feito para pessoas).

## O que existe

| Endereço | O que é |
| --- | --- |
| `/guias` | Índice "Guias para estabelecimentos" (link no rodapé de todas as páginas públicas) |
| `/guias/<slug>` | Um guia. Gerado no build, estático, com 404 para endereços que não existem |
| `/sitemap.xml` | Inclui `/guias` e todos os guias automaticamente, com data de atualização |
| `/robots.txt` | Libera tudo e bloqueia `/api/`, `/painel`, `/acompanhar/`, `/entregador/` e `/convite/` |

Cada guia tem: título e meta description próprios, canonical, Open Graph e Twitter (imagem 1200x630 em `public/img/guias/og/`), JSON-LD com `Article`, `BreadcrumbList` e `FAQPage`, trilha de navegação visível, resumo "Em poucas palavras", sumário com âncoras, perguntas frequentes, links internos para outros guias, uma ou duas menções ao Pitou (quadro "Como o Pitou ajuda aqui") e chamada para a demonstração.

Áreas privadas ficam fora do índice de três formas: `robots.txt`, `X-Robots-Tag: noindex, nofollow` (em `next.config.mjs`) e meta `robots` nas próprias páginas (`/painel`, `/entrar`, `/acompanhar`, `/entregador`, `/convite`).

## Palavras-chave e intenção de busca

Pesquisa de 2026-11-29. Os primeiros resultados para esses temas são de blogs de sistemas para restaurantes (Saipos, Vuupt, Anota AI), bancos e maquininhas (PagBank) e portais de varejo. Eles ganham por volume e autoridade; o espaço do Pitou está em respostas mais práticas e específicas para quem tem entregadores próprios (calculadoras, tabelas, passo a passo, telas reais).

| Guia | Busca principal | Variações | Intenção |
| --- | --- | --- | --- |
| Organizar entregas de hamburgueria | como organizar entregas de hamburgueria | delivery de hamburgueria, fluxo de pedidos delivery | Aprender (dono com problema no pico) |
| Taxa de entrega | como calcular taxa de entrega | taxa de entrega por km, quanto cobrar de taxa de entrega, taxa por bairro | Aprender + ferramenta (calculadora) |
| Rastrear motoboys | rastrear motoboy em tempo real | rastreamento de entregadores, app para rastrear motoboy | Comparar soluções (perto da compra) |
| Delivery próprio ou iFood | delivery próprio ou ifood | delivery próprio vale a pena, comissão ifood restaurante, vender sem ifood | Decidir (simulador) |
| Reduzir custos | como reduzir custos com delivery | custos do delivery, diminuir gastos com motoboy, margem de lucro delivery | Aprender |
| Gerenciar entregadores | como gerenciar entregadores | gestão de entregadores, como pagar motoboy por entrega | Aprender + comparar |
| Cashback | cashback para restaurantes | programa de fidelidade restaurante, como fidelizar clientes delivery | Aprender + comparar |
| Cardápio digital | como criar cardápio digital | cardápio digital com pedido pelo whatsapp, cardápio online restaurante | Aprender + comparar |

Próximos temas com boa chance (mesma lógica, para quem tem entrega própria): "como fazer delivery pelo WhatsApp", "quanto pagar motoboy por entrega", "código de confirmação de entrega", "como evitar golpe na entrega", "delivery de pizzaria: como organizar", "delivery de açaí", "tempo médio de entrega delivery", "raio de entrega ideal", "como divulgar delivery próprio", "planilha de controle de entregas".

## Como publicar um guia novo

1. Crie `lib/guias/conteudo/<nome>.ts` seguindo um dos existentes (tipos em `lib/guias/tipos.ts`). Texto aceita `**negrito**` e `[link](/guias/outro-guia)`.
2. Importe e acrescente na lista de `lib/guias/index.ts`. Página, sitemap, índice e dados estruturados saem sozinhos.
3. Imagens reais do produto em `public/img/guias/` (WebP, até ~1400 px de largura). Declare largura e altura exatas.
4. Gere a imagem de compartilhamento: veja o cabeçalho de `scripts/og-guias.py`.
5. Rode `npm run test:guias` (confere tamanhos, links, imagens, conteúdo mínimo e repetição de palavra-chave).
6. Com o site rodando (`npm run build && npm start`), rode `npm run test:seo`.
7. Depois do deploy, peça a indexação da nova URL no Search Console (Inspeção de URL → Solicitar indexação).

Regras de conteúdo: responder a pergunta logo no início, ser útil mesmo para quem nunca vai usar o Pitou, usar exemplos marcados como ilustrativos (nada de estatística inventada), citar números de terceiros só com recomendação de conferir a fonte atual, e no máximo dois quadros sobre o Pitou por guia. Ao revisar um guia, atualize `atualizadoEm`.

## Search Console

A propriedade de domínio `pitou.com.br` já está verificada (registro TXT no Cloudflare; não remova). Depois do merge:

1. Sitemaps → reenviar `https://pitou.com.br/sitemap.xml` (as URLs novas aparecem na próxima leitura).
2. Inspeção de URL → `https://pitou.com.br/guias` → Solicitar indexação. Repetir para 2 ou 3 guias principais; o resto vem pelo sitemap e pelos links internos.
3. Em 2 a 4 semanas: Desempenho → filtrar páginas que contêm `/guias/` para ver consultas, impressões e cliques. Ajustar títulos e descrições das páginas com muita impressão e pouco clique.
4. Melhorias → "Navegação estrutural" e "Perguntas frequentes" devem listar os guias como válidos.
