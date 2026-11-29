import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "cashback-para-restaurantes",
  titulo: "Como implementar cashback em restaurantes",
  tituloSeo: "Cashback para restaurantes: como implementar",
  descricao: "Como criar um programa de cashback no seu restaurante ou delivery: percentual, validade, regras claras, cálculo do custo e como fazer o cliente voltar.",
  palavraChave: "cashback para restaurantes",
  variacoes: ["como fazer cashback no restaurante", "programa de fidelidade restaurante", "cashback delivery", "como fidelizar clientes delivery", "cashback lanchonete"],
  categoria: "Vendas e fidelização",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Cashback é devolver ao cliente parte do valor da compra como crédito para usar no próximo pedido. Para um restaurante, ele funciona melhor do que um desconto imediato porque só custa quando o cliente volta. Implementar bem exige três decisões: quanto devolver, por quanto tempo o crédito vale e como o cliente fica sabendo do saldo.",
  pontos: [
    "Cashback é crédito para a próxima compra, não desconto na compra atual.",
    "Percentuais entre 3% e 10% são comuns; escolha um que caiba na sua margem.",
    "Defina validade, valor mínimo para usar e se o crédito acumula, e deixe as regras visíveis.",
    "O cliente precisa ver o saldo sem esforço, de preferência no momento do pedido.",
    "Ligue o cashback ao telefone do cliente para funcionar no WhatsApp, no balcão e no cardápio.",
  ],
  capa: {
    src: "/img/guias/cashback-novo-pedido.webp",
    alt: "Formulário de novo pedido do Pitou sugerindo uma cliente recorrente e informando o cashback de 5% após a entrega",
    legenda: "Com telefone e valor do pedido, o cliente ganha cashback quando a entrega é concluída.",
    largura: 720,
    altura: 1008,
    celular: true,
  },
  secoes: [
    {
      id: "o-que-e",
      titulo: "Cashback, desconto e cartão fidelidade: qual a diferença",
      blocos: [
        { t: "tabela", legenda: "Formas de fidelizar clientes", cabecalho: ["Mecanismo", "Como funciona", "Quando custa"], linhas: [
          ["Desconto", "Preço menor na compra atual", "Em toda compra com desconto, volte o cliente ou não"],
          ["Cartão fidelidade", "A cada X compras, ganha um item", "Quando o cliente completa o cartão"],
          ["Cashback", "Parte do valor vira crédito para a próxima compra", "Só quando o cliente volta e usa o crédito"],
        ] },
        { t: "p", texto: "O cashback combina o melhor dos dois: o cliente sente que ganhou algo em todas as compras, e o custo só existe quando ele faz um novo pedido. Créditos que vencem sem uso não custam nada, embora o objetivo seja que eles sejam usados." },
      ],
    },
    {
      id: "percentual",
      titulo: "Quanto devolver: escolhendo o percentual",
      blocos: [
        { t: "p", texto: "O percentual precisa ser percebido pelo cliente e caber na sua margem. Uma forma de pensar:" },
        { t: "lista", itens: [
          "Calcule a margem de contribuição média dos seus pedidos (preço menos custo do produto, embalagem e taxas).",
          "Defina quanto dessa margem você aceita investir para trazer o cliente de volta.",
          "Lembre que o crédito é usado numa compra futura, que também gera margem.",
        ] },
        { t: "p", texto: "Exemplo ilustrativo: com ticket médio de R$ 60 e cashback de 5%, o cliente ganha R$ 3,00 de crédito. Se ele voltar e gastar outros R$ 60, o custo efetivo foi de R$ 3,00 sobre R$ 120 em vendas, ou 2,5%. Para comparação, a comissão de um marketplace incide em todos os pedidos." },
        { t: "dica", titulo: "Comece simples", texto: "Um único percentual para todos os pedidos é mais fácil de explicar do que faixas e categorias. Depois de alguns meses, olhe quantos clientes voltaram e ajuste." },
      ],
    },
    {
      id: "regras",
      titulo: "Regras que precisam estar claras",
      blocos: [
        { t: "p", texto: "O Código de Defesa do Consumidor exige informação clara sobre ofertas. Para o cashback, isso significa deixar por escrito, onde o cliente vê:" },
        { t: "lista", itens: [
          "O percentual devolvido e sobre qual valor ele é calculado (com ou sem taxa de entrega).",
          "Quando o crédito fica disponível (por exemplo, depois que a entrega é concluída).",
          "A validade do crédito.",
          "Se existe valor mínimo de pedido para usar o saldo.",
          "Se o crédito pode ser usado junto com outras promoções.",
          "Em quais canais ele vale: delivery, balcão, cardápio online.",
        ] },
      ],
    },
    {
      id: "como-implementar",
      titulo: "Como implementar, passo a passo",
      blocos: [
        { t: "lista", numerada: true, itens: [
          "**Escolha o identificador do cliente.** No delivery, o telefone (WhatsApp) é o mais prático: o cliente não precisa criar conta nem lembrar de senha.",
          "**Defina percentual, validade e regras** e escreva tudo em poucas linhas.",
          "**Registre o crédito a cada pedido concluído**, de forma automática se possível. Cálculo manual em planilha costuma ser abandonado na primeira semana movimentada.",
          "**Mostre o saldo no momento certo**: quando o cliente faz um novo pedido e logo depois de receber a entrega.",
          "**Ofereça o uso do saldo** sem que o cliente precise pedir. Quem atende vê o crédito e pergunta se quer usar.",
          "**Divulgue**: na embalagem, no cardápio, na mensagem de acompanhamento do pedido e nas redes sociais.",
        ] },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "No Pitou, o cashback é ligado ao telefone do cliente. Você escolhe o percentual, e o crédito é gerado quando a entrega é concluída. Na tela de acompanhamento, o cliente vê quanto ganhou e o saldo; no próximo pedido, o painel avisa que ele tem crédito e pergunta se quer usar.", acao: "demo" },
      ],
    },
    {
      id: "canal-proprio",
      titulo: "Cashback como ponte para o canal próprio",
      blocos: [
        { t: "p", texto: "Um dos usos mais rentáveis do cashback é dar ao cliente um motivo para pedir direto com você em vez de pelo marketplace. Ele recebe crédito apenas nos pedidos feitos no seu canal, e você deixa de pagar comissão sobre um cliente que já conhece o restaurante. Veja a comparação completa em [delivery próprio ou iFood](/guias/delivery-proprio-ou-ifood)." },
        { t: "p", texto: "Para receber esses pedidos com organização, um [cardápio digital próprio](/guias/como-criar-cardapio-digital) com pedido pelo WhatsApp é o complemento natural." },
      ],
    },
    {
      id: "medir",
      titulo: "Como saber se está funcionando",
      blocos: [
        { t: "lista", itens: [
          "**Taxa de retorno**: quantos clientes que ganharam crédito fizeram um novo pedido em 30 ou 60 dias.",
          "**Frequência**: intervalo médio entre pedidos do mesmo cliente, antes e depois do cashback.",
          "**Créditos usados x vencidos**: muitos créditos vencendo indicam validade curta demais ou divulgação fraca.",
          "**Custo efetivo**: total de créditos usados dividido pelo total vendido no período.",
        ] },
      ],
    },
  ],
  perguntas: [
    { q: "Qual é a melhor porcentagem de cashback para restaurante?", a: "Não existe um número único. Percentuais entre 3% e 10% são comuns; o certo é o que o cliente percebe como vantagem e que cabe na sua margem. Comece com um valor simples, como 5%, e ajuste depois de medir o retorno." },
    { q: "O crédito do cashback precisa ter validade?", a: "Não é obrigatório, mas uma validade (por exemplo, 30 ou 60 dias) incentiva o cliente a voltar logo. O importante é informar a validade de forma clara antes da compra." },
    { q: "Cashback funciona para pedidos feitos pelo WhatsApp?", a: "Funciona, desde que o crédito esteja ligado ao telefone do cliente e seja registrado em cada pedido. Assim ele vale no WhatsApp, no cardápio online e no balcão." },
    { q: "Cashback é melhor que desconto?", a: "Para fidelizar, costuma ser. O desconto custa em toda compra; o cashback só custa quando o cliente volta, que é exatamente o comportamento que você quer incentivar." },
  ],
  relacionados: ["delivery-proprio-ou-ifood", "como-criar-cardapio-digital", "como-reduzir-custos-com-delivery"],
};

export default guia;
