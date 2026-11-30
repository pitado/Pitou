import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "como-reduzir-custos-com-delivery",
  titulo: "Como reduzir custos com delivery sem piorar a entrega",
  tituloSeo: "Como reduzir custos com delivery: 10 formas práticas",
  descricao: "Dez formas práticas de reduzir o custo do delivery do seu restaurante: taxa de entrega certa, raio, rotas, pagamento dos entregadores, comissões e retrabalho.",
  palavraChave: "como reduzir custos com delivery",
  variacoes: ["reduzir custo de entrega restaurante", "custos do delivery", "diminuir gastos com motoboy", "delivery mais barato restaurante", "margem de lucro delivery"],
  categoria: "Custos e preços",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Reduzir custos com delivery não é pagar menos ao entregador nem trocar a embalagem por uma pior. Os maiores desperdícios costumam estar em lugares menos visíveis: taxa de entrega abaixo do custo, raio grande demais, entregador parado esperando pedido, entregas refeitas e comissões sobre clientes que já eram seus. Este guia lista dez pontos para atacar, em ordem de impacto.",
  pontos: [
    "Meça o custo por entrega antes de cortar qualquer coisa.",
    "Ajuste a taxa de entrega e o raio de atendimento ao custo real.",
    "Reduza o tempo parado: entregador esperando pedido também custa.",
    "Evite retrabalho: endereço errado, pedido incompleto e segunda viagem.",
    "Leve clientes recorrentes para o canal próprio, sem comissão por pedido.",
  ],
  capa: {
    src: "/img/guias/historico.webp",
    alt: "Histórico de entregas do Pitou com entregas por dia, horários de pico e resumo por entregador",
    legenda: "Entregas por dia e horários de pico ajudam a dimensionar a equipe e cortar custo ocioso.",
    largura: 1400,
    altura: 729,
  },
  secoes: [
    {
      id: "medir",
      titulo: "1. Saiba quanto custa cada entrega",
      blocos: [
        { t: "p", texto: "Sem esse número, qualquer corte é chute. Some, para um mês: o que foi pago aos entregadores, combustível (se for por sua conta), embalagens de entrega, taxas de pagamento, ferramentas e comissões. Divida pelo número de entregas. Esse é o seu **custo médio por entrega**." },
        { t: "p", texto: "Depois, faça a mesma conta separando por canal (marketplace, WhatsApp, cardápio próprio) e por faixa de distância. É comum descobrir que entregas longas ou de um canal específico estão dando prejuízo." },
      ],
    },
    {
      id: "taxa",
      titulo: "2. Cobre uma taxa de entrega que cubra o custo",
      blocos: [
        { t: "p", texto: "Se a taxa média que você cobra é menor do que o custo médio por entrega, a diferença sai da margem do produto em todo pedido. Revise a tabela com o método do guia [como calcular a taxa de entrega](/guias/como-calcular-taxa-de-entrega), que tem uma calculadora pronta." },
      ],
    },
    {
      id: "raio",
      titulo: "3. Revise o raio de entrega",
      blocos: [
        { t: "p", texto: "Uma entrega a 9 km pode ocupar um entregador pelo tempo de duas ou três entregas curtas. Se esses pedidos distantes forem poucos e com ticket baixo, considere reduzir o raio ou criar uma faixa de taxa específica para eles, com pedido mínimo." },
      ],
    },
    {
      id: "ociosidade",
      titulo: "4. Dimensione a equipe pelos horários de pico",
      blocos: [
        { t: "p", texto: "Entregador fixo com diária no horário morto é custo sem entrega. Olhe o histórico de pedidos por hora e por dia da semana e monte a escala em cima disso: mais gente de sexta a domingo à noite, menos no começo da semana. Para as horas de exceção, entregadores pagos por entrega ajudam a cobrir o pico sem custo fixo." },
        { t: "figura", figura: { src: "/img/guias/entregadores.webp", alt: "Aba Entregadores do Pitou com mapa, desempenho de cada entregador e valores a acertar", legenda: "Desempenho por entregador e valor a pagar por entregas no período.", largura: 1400, altura: 997 } },
      ],
    },
    {
      id: "tempo-parado",
      titulo: "5. Corte o tempo de balcão",
      blocos: [
        { t: "p", texto: "Cada minuto que o entregador espera o pedido ficar pronto é um minuto em que ele não está entregando. Avisar a cozinha da ordem de saída, deixar a embalagem pronta antes do lanche e atribuir o entregador assim que o pedido entra em preparo reduzem esse tempo. O guia [como organizar as entregas de uma hamburgueria](/guias/como-organizar-entregas-hamburgueria) detalha esse fluxo." },
      ],
    },
    {
      id: "rotas",
      titulo: "6. Agrupe entregas próximas com critério",
      blocos: [
        { t: "p", texto: "Duas entregas no mesmo bairro numa só saída economizam quase uma viagem inteira. O critério é não segurar pedido pronto por muito tempo: o custo de uma reclamação ou de um pedido refeito é maior do que o de uma viagem extra." },
      ],
    },
    {
      id: "retrabalho",
      titulo: "7. Elimine o retrabalho",
      blocos: [
        { t: "p", texto: "Pedido refeito é o custo mais caro do delivery: paga-se o produto duas vezes e a entrega duas vezes. As causas mais comuns e como evitar:" },
        { t: "tabela", legenda: "Causas de retrabalho no delivery", cabecalho: ["Causa", "Como evitar"], linhas: [
          ["Endereço errado ou incompleto", "Pedir ponto de referência e deixar o cliente confirmar a localização pelo celular"],
          ["Item esquecido", "Checklist de conferência na expedição"],
          ["Pedido trocado entre clientes", "Número do pedido na embalagem e entregador atribuído no sistema"],
          ["\"Não recebi\"", "Confirmação na porta, por código ou foto"],
          ["Lanche frio ou desmontado", "Meta de tempo e embalagem adequada"],
        ] },
      ],
    },
    {
      id: "comissoes",
      titulo: "8. Pare de pagar comissão sobre clientes que já são seus",
      blocos: [
        { t: "p", texto: "Se um cliente pede toda semana pelo marketplace, você paga comissão toda semana por um cliente que já conhece o seu restaurante. Oferecer um motivo para ele pedir direto, como preço de balcão ou cashback, reduz esse custo sem perder a venda. Veja a comparação completa em [delivery próprio ou iFood](/guias/delivery-proprio-ou-ifood)." },
      ],
    },
    {
      id: "ligacoes",
      titulo: "9. Reduza ligações e mensagens repetitivas",
      blocos: [
        { t: "p", texto: "\"Já saiu?\", \"Quanto tempo falta?\", \"O entregador está perdido\". Cada uma dessas conversas ocupa alguém da equipe. Um link de acompanhamento enviado ao cliente responde a maioria delas automaticamente. Saiba como em [como rastrear motoboys em tempo real](/guias/como-rastrear-motoboy-em-tempo-real)." },
      ],
    },
    {
      id: "acertos",
      titulo: "10. Organize o pagamento dos entregadores",
      blocos: [
        { t: "p", texto: "Acerto feito de memória ou em caderno gera erro para os dois lados. Registre cada entrega com o entregador responsável e o valor combinado, e faça o acerto a partir desse registro. Além de evitar pagar a mais, isso reduz conflito com a equipe." },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "O Pitou registra cada entrega com o entregador e o valor combinado por entrega, mostra quanto há a acertar e guarda o histórico de acertos. O histórico de pedidos mostra horários de pico, tempo médio e taxas recebidas, e o código de entrega encerra cada pedido com confirmação do cliente.", acao: "demo" },
      ],
    },
    {
      id: "por-onde-comecar",
      titulo: "Por onde começar",
      blocos: [
        { t: "p", texto: "Se for escolher só três ações para este mês: calcule o custo por entrega, ajuste a taxa de entrega ao custo e monte a escala pelos horários de pico. São as que mais costumam aparecer no resultado do mês seguinte." },
      ],
    },
  ],
  perguntas: [
    { q: "Qual é o maior custo do delivery próprio?", a: "Em geral, o pagamento dos entregadores. Por isso as maiores economias vêm de dimensionar a equipe pelos horários de pico, reduzir o tempo parado e cobrar uma taxa de entrega que cubra o custo." },
    { q: "Pagar o entregador por entrega é mais barato que diária?", a: "Depende do volume. Com poucos pedidos, pagar por entrega evita custo ocioso. Com volume alto e constante, uma diária ou equipe fixa pode sair mais barata por entrega. Faça a conta com o número de entregas por turno." },
    { q: "Como reduzir custo sem piorar a experiência do cliente?", a: "Ataque desperdícios que o cliente não vê: retrabalho, tempo de balcão, rotas mal planejadas e comissão sobre clientes recorrentes. Cortar embalagem ou atrasar entregas para agrupar pedidos costuma sair mais caro em reclamações." },
  ],
  relacionados: ["como-calcular-taxa-de-entrega", "delivery-proprio-ou-ifood", "como-gerenciar-entregadores-proprios"],
};

export default guia;
