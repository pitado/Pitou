import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "como-calcular-taxa-de-entrega",
  titulo: "Como calcular a taxa de entrega do seu delivery",
  tituloSeo: "Como calcular a taxa de entrega (com calculadora)",
  descricao: "Aprenda a calcular a taxa de entrega por km ou por bairro, somando pagamento do entregador, combustível e desgaste. Inclui calculadora e tabela pronta.",
  palavraChave: "como calcular taxa de entrega",
  variacoes: ["taxa de entrega por km", "quanto cobrar de taxa de entrega", "calcular frete delivery", "taxa de entrega por bairro", "calculadora taxa de entrega"],
  categoria: "Custos e preços",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "A taxa de entrega certa é aquela que cobre o custo real de levar o pedido até o cliente, sem assustar quem está decidindo se compra. Para chegar nela, você precisa saber quanto custa cada entrega na sua operação e escolher um modelo de cobrança simples de explicar: por quilômetro, por faixa de distância ou por bairro.",
  pontos: [
    "Custo de uma entrega = pagamento do entregador + custo por km rodado (ida e volta) + custos fixos rateados.",
    "Cobrar por faixas de distância (por exemplo, até 3 km, de 3 a 5 km, de 5 a 8 km) é o modelo mais fácil de comunicar.",
    "Arredonde para valores redondos e revise a tabela quando o combustível ou o pagamento do entregador mudar.",
    "Taxa grátis é uma decisão de marketing: o custo continua existindo e precisa estar no preço ou na margem.",
  ],
  capa: {
    src: "/img/guias/novo-pedido-taxa.webp",
    alt: "Formulário de novo pedido do Pitou com valor do pedido, forma de pagamento, taxa de entrega de R$ 6,00 e troco",
    legenda: "No novo pedido, a taxa de entrega entra junto com o valor e o troco, e o total a cobrar aparece pronto.",
    largura: 760,
    altura: 1373,
    celular: true,
  },
  secoes: [
    {
      id: "custo-real",
      titulo: "Primeiro: quanto custa uma entrega para você",
      blocos: [
        { t: "p", texto: "Muitos estabelecimentos copiam a taxa do concorrente. O risco é cobrar menos do que custa e pagar a diferença em cada pedido. Antes de definir o preço, some os custos que existem em toda entrega:" },
        { t: "lista", itens: [
          "**Pagamento do entregador**: o valor fixo por entrega, a diária dividida pelo número de entregas ou o salário e encargos divididos pelas entregas do mês.",
          "**Custo por km rodado**: combustível, manutenção, pneus e desgaste da moto. Se o entregador usa a moto dele, esse custo costuma estar embutido no que você paga a ele.",
          "**Distância de ida e volta**: o entregador precisa voltar. Uma entrega a 4 km representa cerca de 8 km rodados.",
          "**Custos indiretos**: embalagem térmica, bag, celular, internet, seguro e o sistema que você usa para gerenciar as entregas, divididos pelo número de entregas do mês.",
        ] },
        { t: "h3", texto: "A fórmula" },
        { t: "p", texto: "**Custo da entrega = valor pago ao entregador + (distância × 2 × custo por km) + custo indireto por entrega**" },
        { t: "p", texto: "Exemplo ilustrativo: você paga R$ 6,00 por entrega ao motoboy, estima R$ 0,50 por km rodado e tem R$ 0,80 de custos indiretos por entrega. Para um cliente a 4 km: 6,00 + (4 × 2 × 0,50) + 0,80 = **R$ 10,80**. Se a taxa cobrada for R$ 7,00, cada entrega nessa distância tira R$ 3,80 da sua margem." },
        { t: "dica", titulo: "Quando o entregador recebe por entrega", texto: "Se o motoboy usa a moto própria e recebe um valor por entrega que já inclui combustível, deixe o custo por km em zero na conta e use apenas o valor pago por entrega (que pode variar por faixa de distância)." },
      ],
    },
    {
      id: "calculadora",
      titulo: "Calculadora de taxa de entrega",
      blocos: [
        { t: "p", texto: "Preencha com os números da sua operação. A calculadora mostra o custo estimado de uma entrega e uma tabela de taxas por distância, já arredondadas." },
        { t: "calculadora", tipo: "taxa-de-entrega" },
        { t: "p", texto: "Os valores são uma estimativa a partir do que você informou. Confira com o que realmente foi pago aos entregadores no último mês para ajustar o custo por km." },
      ],
    },
    {
      id: "modelos",
      titulo: "Modelos de cobrança: por km, por faixa ou por bairro",
      blocos: [
        { t: "tabela", legenda: "Comparação dos modelos de taxa de entrega", cabecalho: ["Modelo", "Como funciona", "Vantagem", "Cuidado"], linhas: [
          ["Por km", "Valor base + valor por km até o cliente", "Mais justo com a distância real", "Exige calcular a rota a cada pedido"],
          ["Por faixa de distância", "Um preço para cada faixa (até 3 km, 3 a 5 km...)", "Fácil de comunicar e de conferir", "Clientes no limite da faixa pagam um pouco mais"],
          ["Por bairro", "Tabela com um preço por bairro ou zona", "Familiar para o cliente", "Bairros grandes têm distâncias muito diferentes"],
          ["Taxa única", "Mesmo valor para todos dentro do raio", "Simples", "Entregas longas dão prejuízo"],
          ["Grátis acima de um valor", "Isenta a taxa a partir de um pedido mínimo", "Aumenta o ticket médio", "O custo sai da sua margem"],
        ] },
        { t: "p", texto: "Para a maioria dos restaurantes e lanchonetes com entregadores próprios, **faixas de distância** equilibram justiça e simplicidade. Use três ou quatro faixas e defina um raio máximo de entrega." },
      ],
    },
    {
      id: "pedido-minimo",
      titulo: "Pedido mínimo e frete grátis",
      blocos: [
        { t: "p", texto: "Frete grátis vende, mas não é de graça. Se você decidir isentar a taxa, faça isso de forma controlada:" },
        { t: "lista", itens: [
          "Isente apenas acima de um valor de pedido em que a sua margem cubra o custo da entrega.",
          "Limite a isenção às faixas de distância mais curtas.",
          "Use como campanha com prazo (por exemplo, nas terças-feiras), e não como regra permanente sem conta.",
        ] },
        { t: "p", texto: "Uma alternativa que costuma fidelizar mais do que frete grátis é devolver parte do valor como crédito para a próxima compra. Veja [como implementar cashback no restaurante](/guias/cashback-para-restaurantes)." },
      ],
    },
    {
      id: "comunicar",
      titulo: "Como comunicar a taxa sem perder o cliente",
      blocos: [
        { t: "lista", itens: [
          "Mostre a taxa antes de o cliente fechar o pedido. Surpresa no final é a maior causa de desistência.",
          "Publique a tabela de faixas ou bairros no cardápio e na mensagem automática do WhatsApp.",
          "Use valores redondos (R$ 5, R$ 7, R$ 9). Centavos dão a impressão de cálculo arbitrário.",
          "Explique o que a taxa inclui quando fizer sentido: entrega rastreada, embalagem térmica, entregador próprio.",
        ] },
      ],
    },
    {
      id: "revisar",
      titulo: "Revise a taxa com dados reais",
      blocos: [
        { t: "p", texto: "Depois de um mês, compare o total arrecadado com taxas de entrega com o total pago aos entregadores e os custos de operação. Se a diferença for negativa, a taxa está baixa ou o raio está grande demais. Esse acompanhamento também aparece no guia [como reduzir custos com delivery](/guias/como-reduzir-custos-com-delivery)." },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "No Pitou você registra a taxa de entrega em cada pedido e o valor que paga a cada entregador por entrega. O histórico soma o que entrou de taxa e o painel de entregadores mostra quanto há para acertar com cada um, o que deixa essa comparação pronta no fim do mês.", acao: "demo" },
      ],
    },
  ],
  perguntas: [
    { q: "Qual é a taxa de entrega média por km?", a: "Não existe um valor único: depende do que você paga ao entregador, do preço do combustível na sua cidade e do trânsito. O caminho mais seguro é calcular o seu custo por entrega com a fórmula deste guia e definir a taxa a partir dele." },
    { q: "É melhor cobrar taxa por bairro ou por km?", a: "Por faixa de distância costuma ser o melhor meio-termo: é justo com a distância e simples de explicar. A tabela por bairro funciona bem em cidades onde os bairros são pequenos e regulares." },
    { q: "Posso cobrar taxa de entrega e pedido mínimo ao mesmo tempo?", a: "Pode, desde que as duas regras estejam informadas de forma clara ao cliente antes da compra." },
    { q: "Devo considerar a volta do entregador no cálculo?", a: "Sim. O entregador precisa voltar ao estabelecimento para pegar o próximo pedido, então o custo por km deve considerar ida e volta." },
  ],
  relacionados: ["como-reduzir-custos-com-delivery", "delivery-proprio-ou-ifood", "como-gerenciar-entregadores-proprios"],
};

export default guia;
