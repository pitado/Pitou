import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "delivery-proprio-ou-ifood",
  titulo: "Delivery próprio ou iFood: qual compensa mais?",
  tituloSeo: "Delivery próprio ou iFood: qual compensa mais?",
  descricao: "Compare delivery próprio e iFood com números: comissões, custo do entregador, alcance e relacionamento com o cliente. Inclui simulador e quando usar os dois.",
  palavraChave: "delivery próprio ou ifood",
  variacoes: ["delivery próprio vale a pena", "ifood ou delivery próprio", "comissão ifood restaurante", "como sair do ifood", "vender sem ifood"],
  categoria: "Custos e preços",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Não existe uma resposta única: o iFood traz clientes novos e cobra por isso; o delivery próprio dá margem e relacionamento, mas exige estrutura. Para a maioria dos restaurantes, a decisão mais rentável não é escolher um lado, e sim saber quanto cada pedido custa em cada canal e levar os clientes recorrentes para o canal próprio.",
  pontos: [
    "Marketplaces cobram comissão sobre cada pedido, além de taxas de pagamento online e, em alguns planos, mensalidade.",
    "No delivery próprio, o custo principal é o entregador e a divulgação; não há comissão sobre o pedido.",
    "O marketplace é forte para conquistar o primeiro pedido; o canal próprio é melhor para o segundo, o terceiro e os seguintes.",
    "Compare o custo por pedido nos dois canais com os seus números, não com médias de mercado.",
    "Uma estratégia comum: manter-se no app para ser encontrado e incentivar o cliente a pedir direto na próxima vez.",
  ],
  capa: {
    src: "/img/guias/cardapio-checkout.webp",
    alt: "Cardápio digital próprio no celular com o resumo do pedido e o botão de enviar pelo WhatsApp",
    legenda: "Pedido feito no cardápio próprio do estabelecimento, sem comissão por venda.",
    largura: 720,
    altura: 1226,
    celular: true,
  },
  secoes: [
    {
      id: "como-cobra-marketplace",
      titulo: "Como os marketplaces cobram",
      blocos: [
        { t: "p", texto: "Aplicativos como o iFood funcionam com planos. De forma geral, há um plano em que o restaurante faz a própria entrega e paga uma comissão menor, e um plano em que a plataforma cuida da entrega e a comissão é maior. Em cima disso podem incidir uma taxa sobre pedidos pagos online e uma mensalidade a partir de determinado faturamento." },
        { t: "p", texto: "Os percentuais mudam com o tempo e variam por região e negociação. Referências públicas recentes citam comissões na faixa de 12% no plano com entrega própria e em torno de 23% no plano com entrega da plataforma, mais cerca de 3% sobre pagamentos online. **Antes de decidir, confira a tabela atual no portal de parceiros da plataforma** e use os seus números no simulador abaixo." },
        { t: "dica", titulo: "Olhe o custo total, não só a comissão", texto: "Some comissão, taxa de pagamento online, mensalidade e os descontos e promoções que você banca dentro do app. É comum o custo real por pedido ficar bem acima da comissão anunciada." },
      ],
    },
    {
      id: "custo-proprio",
      titulo: "Quanto custa o delivery próprio",
      blocos: [
        { t: "p", texto: "No canal próprio não há comissão sobre o pedido, mas existem custos que precisam entrar na conta:" },
        { t: "lista", itens: [
          "**Entregadores**: valor por entrega, diária ou salário. É o maior custo, e parte dele é coberta pela [taxa de entrega](/guias/como-calcular-taxa-de-entrega).",
          "**Taxas de pagamento**: maquininha, Pix ou link de pagamento.",
          "**Ferramentas**: cardápio digital, sistema de pedidos e de gestão de entregas.",
          "**Divulgação**: o cliente precisa saber que pode pedir direto com você.",
          "**Tempo da equipe**: atender o WhatsApp e organizar a saída dos pedidos.",
        ] },
      ],
    },
    {
      id: "simulador",
      titulo: "Simulador: quanto você paga por pedido em cada canal",
      blocos: [
        { t: "p", texto: "Informe o ticket médio e os custos da sua operação. O simulador compara o custo de um pedido no marketplace e no canal próprio. Os percentuais vêm preenchidos apenas como ponto de partida: troque pelos do seu contrato." },
        { t: "calculadora", tipo: "ifood-ou-proprio" },
      ],
    },
    {
      id: "comparativo",
      titulo: "Além do dinheiro: o que cada canal oferece",
      blocos: [
        { t: "tabela", legenda: "Delivery próprio e marketplace lado a lado", cabecalho: ["Critério", "Marketplace", "Delivery próprio"], linhas: [
          ["Novos clientes", "Alto: milhões de pessoas já usam o app", "Depende da sua divulgação"],
          ["Custo por pedido", "Comissão e taxas sobre cada venda", "Sem comissão; custo do entregador e das ferramentas"],
          ["Dados do cliente", "Limitados pelas regras da plataforma", "Seus: telefone, histórico e preferências"],
          ["Preço", "Muitos restaurantes aumentam o preço no app para compensar a comissão", "Pode ser o preço do balcão"],
          ["Fidelização", "O cliente é fiel ao app e compara com concorrentes na mesma tela", "Cashback, cupons e atendimento direto"],
          ["Estrutura necessária", "Menor, se a plataforma entregar", "Equipe de entrega e organização"],
        ] },
      ],
    },
    {
      id: "quando-compensa",
      titulo: "Quando cada opção compensa",
      blocos: [
        { t: "h3", texto: "O marketplace tende a compensar quando" },
        { t: "lista", itens: [
          "O estabelecimento é novo e ainda não tem base de clientes.",
          "O volume é baixo demais para manter entregadores próprios ocupados.",
          "A margem do produto suporta a comissão.",
        ] },
        { t: "h3", texto: "O delivery próprio tende a compensar quando" },
        { t: "lista", itens: [
          "Uma parte relevante dos pedidos vem de clientes que já compraram antes.",
          "O volume nos horários de pico mantém os entregadores ocupados.",
          "Você consegue divulgar o canal próprio na embalagem, no Instagram e no balcão.",
        ] },
      ],
    },
    {
      id: "estrategia-hibrida",
      titulo: "A estratégia híbrida: ser encontrado no app, fidelizar no canal próprio",
      blocos: [
        { t: "p", texto: "Muitos restaurantes usam o marketplace como vitrine e o canal próprio como casa. Funciona assim:" },
        { t: "lista", numerada: true, itens: [
          "O cliente encontra o restaurante no app e faz o primeiro pedido.",
          "Dentro das regras da plataforma, o restaurante apresenta o próprio canal, por exemplo nas redes sociais e no balcão.",
          "No canal próprio, o cliente tem um benefício concreto: preço de balcão, cashback ou um item de cortesia.",
          "A entrega própria é rastreada e bem feita, para que a experiência seja igual ou melhor que a do app.",
        ] },
        { t: "dica", titulo: "Respeite as regras da plataforma", texto: "Os marketplaces costumam ter regras sobre o uso dos dados dos clientes e sobre divulgação de outros canais dentro dos pedidos. Leia o contrato antes de colocar material de divulgação nas entregas feitas pelo app." },
        { t: "p", texto: "O benefício mais citado por restaurantes para trazer o cliente para o canal próprio é o [cashback](/guias/cashback-para-restaurantes). E para receber esses pedidos sem bagunça, um [cardápio digital próprio](/guias/como-criar-cardapio-digital) resolve boa parte do atendimento." },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "O Pitou cuida do lado do delivery próprio: pedidos do WhatsApp e do cardápio digital entram num painel único, os entregadores próprios são acompanhados em tempo real e o cliente ganha cashback para a próxima compra direta. Plano mensal, sem comissão por pedido.", acao: "demo" },
      ],
    },
  ],
  perguntas: [
    { q: "Quanto o iFood cobra de comissão?", a: "Depende do plano escolhido e pode mudar ao longo do tempo. O plano em que o restaurante faz a própria entrega tem comissão menor do que o plano com entrega da plataforma, e pode haver taxa sobre pagamentos online e mensalidade. Consulte sempre a tabela atual no portal de parceiros." },
    { q: "Vale a pena sair do iFood?", a: "Sair de vez raramente é a melhor primeira decisão. O mais seguro é reduzir a dependência: manter-se no app para atrair clientes novos e levar os recorrentes para o canal próprio com um benefício claro." },
    { q: "Posso cobrar preços diferentes no app e no delivery próprio?", a: "Muitos restaurantes fazem isso para compensar a comissão. Verifique as regras atuais do contrato com a plataforma e mantenha os preços sempre informados com clareza ao cliente." },
    { q: "Preciso de motoboy próprio para ter delivery próprio?", a: "Não necessariamente: é possível começar com entregadores autônomos pagos por entrega. À medida que o volume cresce, ter uma equipe fixa nos horários de pico costuma sair mais barato e dá mais controle." },
  ],
  relacionados: ["como-calcular-taxa-de-entrega", "cashback-para-restaurantes", "como-reduzir-custos-com-delivery"],
};

export default guia;
