import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "como-criar-cardapio-digital",
  titulo: "Como criar um cardápio digital para o seu delivery",
  tituloSeo: "Como criar um cardápio digital para delivery",
  descricao: "Passo a passo para criar um cardápio digital que vende: organização das categorias, fotos, descrições, preços, link para divulgar e pedido pelo WhatsApp.",
  palavraChave: "como criar cardápio digital",
  variacoes: ["cardápio digital para delivery", "cardápio online restaurante", "cardápio digital com pedido pelo whatsapp", "fazer cardápio online", "cardápio digital lanchonete"],
  categoria: "Vendas e fidelização",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Um cardápio digital é uma página com os seus produtos, fotos e preços que o cliente abre por um link, sem baixar aplicativo. Bem feito, ele substitui a foto do cardápio de papel enviada no WhatsApp, reduz perguntas repetidas e entrega o pedido organizado para a sua equipe. Este guia mostra como montar um do zero.",
  pontos: [
    "Organize os produtos em poucas categorias, na ordem em que o cliente decide (lanches antes de bebidas).",
    "Escreva descrições que respondem dúvidas: ingredientes, tamanho, quantas pessoas serve.",
    "Use fotos reais e com boa luz; uma foto ruim vende menos do que nenhuma.",
    "Tenha um link curto e fixo para divulgar no Instagram, no WhatsApp e na embalagem.",
    "Faça o pedido sair pronto: itens, endereço e pagamento, sem o atendente redigitar.",
  ],
  capa: {
    src: "/img/guias/cardapio-importar.webp",
    alt: "Tela de revisão do Pitou com produtos importados, preços, categorias e descrições antes de salvar o cardápio",
    legenda: "Importação de cardápio no Pitou: os produtos aparecem para revisão antes de ir para o ar.",
    largura: 1400,
    altura: 499,
  },
  secoes: [
    {
      id: "por-que",
      titulo: "Por que ter um cardápio digital próprio",
      blocos: [
        { t: "p", texto: "Quem vende pelo WhatsApp conhece a rotina: o cliente pede o cardápio, recebe uma foto ou PDF, pergunta se tem um item, pergunta o preço da bebida, pede o total. Cada pedido vira uma conversa longa, e no pico a fila de mensagens cresce mais rápido do que a equipe responde." },
        { t: "lista", itens: [
          "**O cliente escolhe sozinho**, no tempo dele, com fotos e preços atualizados.",
          "**O pedido chega completo**, com itens, quantidades, endereço e forma de pagamento.",
          "**Você atualiza na hora**: acabou um item, ele sai do cardápio sem precisar refazer arte.",
          "**Sem comissão por pedido**, diferente dos marketplaces. Veja a comparação em [delivery próprio ou iFood](/guias/delivery-proprio-ou-ifood).",
        ] },
      ],
    },
    {
      id: "estrutura",
      titulo: "1. Estruture as categorias",
      blocos: [
        { t: "p", texto: "Poucas categorias, com nomes que o cliente entende. Para uma hamburgueria, por exemplo: Combos, Lanches, Porções, Bebidas e Sobremesas. Coloque primeiro o que mais vende e o que tem maior margem; bebidas e adicionais vêm depois." },
        { t: "dica", titulo: "Menos é mais", texto: "Cardápios muito longos aumentam o tempo de decisão. Se um produto quase não sai, considere tirá-lo do digital e deixá-lo só no balcão." },
      ],
    },
    {
      id: "descricoes",
      titulo: "2. Escreva descrições que vendem",
      blocos: [
        { t: "p", texto: "A descrição deve responder antes que o cliente pergunte. Compare:" },
        { t: "tabela", legenda: "Exemplo de descrição de produto", cabecalho: ["Fraca", "Melhor"], linhas: [
          ["X-Salada", "Pão brioche, hambúrguer bovino de 150 g, queijo prato, alface, tomate e maionese da casa."],
          ["Porção de batata", "Batata frita crocante, 400 g, serve 2 pessoas. Acompanha cheddar ou barbecue."],
          ["Refrigerante", "Lata 350 ml. Coca-Cola, Guaraná ou Sprite."],
        ] },
        { t: "p", texto: "Inclua peso ou tamanho, quantas pessoas serve e ingredientes que costumam gerar dúvida ou restrição alimentar." },
      ],
    },
    {
      id: "fotos",
      titulo: "3. Fotos: reais, bem iluminadas e consistentes",
      blocos: [
        { t: "lista", itens: [
          "Fotografe com luz natural, perto de uma janela, sem flash.",
          "Use o mesmo fundo e o mesmo ângulo em todas as fotos de uma categoria.",
          "Mostre o produto como ele chega ao cliente, não uma versão impossível de reproduzir.",
          "Comece pelos produtos mais vendidos; não precisa ter foto de tudo no primeiro dia.",
        ] },
      ],
    },
    {
      id: "precos",
      titulo: "4. Preços e informações de entrega",
      blocos: [
        { t: "p", texto: "Mostre o preço de todos os itens e deixe claras as condições de entrega: taxa, raio, pedido mínimo e tempo estimado. Surpresas no fechamento do pedido são a principal causa de desistência. Se ainda não definiu sua taxa, use o guia [como calcular a taxa de entrega](/guias/como-calcular-taxa-de-entrega)." },
      ],
    },
    {
      id: "pedido",
      titulo: "5. Defina como o pedido chega até você",
      blocos: [
        { t: "p", texto: "Existem dois caminhos comuns:" },
        { t: "lista", itens: [
          "**Pedido pelo WhatsApp**: o cliente monta o carrinho e o cardápio gera uma mensagem pronta com itens, endereço e pagamento. É o formato mais familiar para o cliente e para a equipe.",
          "**Pedido direto no sistema**: o pedido entra num painel e alguém confirma. Evita perder pedido no meio das conversas.",
        ] },
        { t: "p", texto: "O ideal é juntar os dois: o cliente envia pelo WhatsApp, como está acostumado, e o pedido também aparece no painel da loja para ser aceito, preparado e despachado." },
        { t: "figura", figura: { src: "/img/guias/cardapio-checkout.webp", alt: "Cardápio digital no celular com o resumo do pedido, nome, endereço e botão Enviar pedido pelo WhatsApp", legenda: "Fechamento do pedido no cardápio digital: o cliente informa nome e endereço e envia pelo WhatsApp.", largura: 720, altura: 1226, celular: true } },
      ],
    },
    {
      id: "divulgar",
      titulo: "6. Divulgue o link",
      blocos: [
        { t: "p", texto: "Um cardápio que ninguém abre não vende. Coloque o link:" },
        { t: "lista", itens: [
          "Na bio do Instagram e nos destaques.",
          "Na mensagem automática de boas-vindas do WhatsApp Business.",
          "Num QR Code na embalagem, no balcão e nas mesas.",
          "No perfil da empresa no Google, no campo de site ou de pedidos.",
        ] },
        { t: "p", texto: "Combine com um benefício para quem pede pelo canal próprio, como [cashback para a próxima compra](/guias/cashback-para-restaurantes)." },
      ],
    },
    {
      id: "erros-comuns",
      titulo: "Erros comuns que fazem o cardápio vender menos",
      blocos: [
        { t: "lista", itens: [
          "**Preço desatualizado**: o cliente pede, descobre outro valor no fechamento e desiste. Atualize o digital junto com o do balcão.",
          "**Item esgotado aparecendo**: tire do ar ou marque como indisponível assim que acabar.",
          "**Link que muda**: se o endereço do cardápio muda a cada atualização, os QR Codes impressos e a bio do Instagram param de funcionar.",
          "**Cardápio que só funciona no computador**: a maior parte dos pedidos vem do celular. Teste no seu antes de divulgar.",
          "**Nenhum caminho para fechar o pedido**: o cliente escolhe e não sabe como enviar. O botão de finalizar precisa estar sempre visível.",
        ] },
      ],
    },
    {
      id: "tirar-do-papel",
      titulo: "Como tirar o cardápio do papel rapidamente",
      blocos: [
        { t: "p", texto: "Se você já tem os produtos numa planilha, num PDF ou num cardápio de outro aplicativo, não precisa cadastrar item por item. Muitas ferramentas permitem importar uma lista com nome e preço e revisar antes de publicar." },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "O Menu Digital do Pitou é um adicional do plano: cardápio com o seu logo e as suas cores, produtos por categoria, fotos, preços e um link exclusivo. Você pode importar os produtos de uma planilha ou de um texto colado e revisar tudo antes de salvar. Os pedidos do cardápio vão para o WhatsApp e também aparecem no painel, prontos para aceitar e despachar.", acao: "demo" },
      ],
    },
  ],
  perguntas: [
    { q: "O que é um cardápio digital?", a: "É uma página na internet com os produtos, fotos e preços do estabelecimento, acessada por um link ou QR Code, sem precisar instalar aplicativo." },
    { q: "Cardápio digital precisa de aplicativo?", a: "Não. Um bom cardápio digital abre no navegador do celular e funciona em qualquer aparelho." },
    { q: "Como receber pedidos do cardápio digital pelo WhatsApp?", a: "O cardápio monta uma mensagem pronta com os itens escolhidos, o endereço e a forma de pagamento. O cliente só toca em enviar e o pedido chega na conversa do estabelecimento." },
    { q: "Preciso de fotos profissionais?", a: "Não. Fotos feitas com celular, com boa luz natural e fundo consistente, funcionam bem. O importante é que mostrem o produto real." },
  ],
  relacionados: ["cashback-para-restaurantes", "delivery-proprio-ou-ifood", "como-organizar-entregas-hamburgueria"],
};

export default guia;
