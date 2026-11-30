import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "como-organizar-entregas-hamburgueria",
  titulo: "Como organizar as entregas de uma hamburgueria",
  tituloSeo: "Como organizar as entregas de uma hamburgueria",
  descricao: "Passo a passo para organizar o delivery da hamburgueria: fluxo do pedido, tempo de preparo, saída dos motoboys, rotas no pico e acompanhamento do cliente.",
  palavraChave: "como organizar entregas de hamburgueria",
  variacoes: ["organizar delivery hamburgueria", "delivery de hamburgueria", "fluxo de pedidos delivery", "hamburgueria delivery dicas"],
  categoria: "Operação",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Hambúrguer é um dos produtos que mais sofrem no delivery: esfria rápido, o pão murcha e o cliente percebe cada minuto de atraso. Organizar as entregas de uma hamburgueria é, no fundo, encurtar o tempo entre a chapa e a porta do cliente sem perder o controle de quem está levando o quê. Este guia mostra um jeito prático de montar esse fluxo, do pedido à confirmação da entrega.",
  pontos: [
    "Defina etapas claras para todo pedido: recebido, em preparo, pronto, em rota e entregue.",
    "Tenha um único lugar onde todos os pedidos aparecem, venham do WhatsApp, do telefone ou do cardápio.",
    "Estabeleça uma meta de tempo (por exemplo, 45 minutos) e acompanhe os pedidos que passam dela.",
    "Agrupe entregas por região no horário de pico, sem segurar pedido pronto por muito tempo.",
    "Dê ao cliente um link para acompanhar a entrega: menos ligações perguntando \"cadê meu lanche?\".",
  ],
  capa: {
    src: "/img/guias/quadro-de-pedidos.webp",
    alt: "Quadro de pedidos do Pitou com colunas Em preparo, Em rota, No destino e Finalizados",
    legenda: "Quadro de pedidos do Pitou: cada coluna é uma etapa da entrega.",
    largura: 1400,
    altura: 758,
  },
  secoes: [
    {
      id: "por-que-desorganiza",
      titulo: "Por que o delivery da hamburgueria desorganiza no pico",
      blocos: [
        { t: "p", texto: "Na maioria das hamburguerias, o problema não aparece numa terça às 15h. Ele aparece na sexta às 20h30, quando chegam vinte pedidos em meia hora por canais diferentes: alguns pelo WhatsApp, outros por telefone, outros por aplicativo. A cozinha trabalha com comandas de papel, o atendente anota o endereço em outro lugar e o motoboy pergunta no balcão qual pacote é o dele." },
        { t: "p", texto: "Os sintomas são conhecidos:" },
        { t: "lista", itens: [
          "Pedido pronto esperando no balcão porque ninguém avisou o entregador.",
          "Dois motoboys indo para o mesmo bairro em horários diferentes.",
          "Cliente ligando para saber onde está o pedido, e ninguém sabendo responder.",
          "Lanche entregue no endereço errado ou trocado com outro pedido.",
          "No fim da noite, ninguém sabe ao certo quantas entregas cada motoboy fez.",
        ] },
        { t: "p", texto: "Tudo isso tem a mesma raiz: a informação do pedido está espalhada. Organizar as entregas começa por juntar essa informação num único fluxo que cozinha, atendimento e entregadores enxergam ao mesmo tempo." },
      ],
    },
    {
      id: "etapas",
      titulo: "1. Defina as etapas de todo pedido",
      blocos: [
        { t: "p", texto: "Antes de qualquer ferramenta, combine com a equipe quais são as etapas de um pedido e o que significa cada uma. Um modelo simples que funciona bem para hamburguerias:" },
        { t: "tabela", legenda: "Etapas sugeridas para o pedido de delivery", cabecalho: ["Etapa", "O que significa", "Quem muda"], linhas: [
          ["Recebido", "Pedido confirmado, com endereço, valor e forma de pagamento", "Atendimento"],
          ["Em preparo", "Foi para a chapa", "Cozinha"],
          ["Pronto", "Embalado e esperando entregador", "Cozinha ou expedição"],
          ["Em rota", "Saiu com um entregador definido", "Entregador"],
          ["Entregue", "Cliente recebeu", "Entregador"],
        ] },
        { t: "p", texto: "O importante é que cada mudança de etapa tenha um responsável. Quando todo mundo pode mudar tudo, ninguém muda nada e o quadro fica desatualizado." },
      ],
    },
    {
      id: "um-lugar-so",
      titulo: "2. Centralize os pedidos de todos os canais",
      blocos: [
        { t: "p", texto: "Se a hamburgueria vende pelo WhatsApp, por telefone e por um cardápio online, cada pedido precisa terminar no mesmo lugar. Pode ser uma planilha no começo, mas ela tem limites: não avisa quando um pedido atrasa, não mostra onde está o entregador e depende de alguém digitar tudo." },
        { t: "p", texto: "Ao centralizar, padronize os dados mínimos de cada pedido: nome e telefone do cliente, endereço completo com ponto de referência, valor, forma de pagamento, troco e observações (\"sem cebola\", \"interfone quebrado\")." },
        { t: "dica", titulo: "Pedido pelo WhatsApp", texto: "Boa parte dos pedidos de hamburgueria chega por conversa no WhatsApp. Evite redigitar: copie a conversa e cole no sistema que você usa, desde que ele consiga extrair nome, telefone, endereço e itens. Isso reduz erro de endereço, que é uma das causas mais comuns de atraso." },
      ],
    },
    {
      id: "meta-de-tempo",
      titulo: "3. Crie uma meta de tempo e acompanhe os atrasos",
      blocos: [
        { t: "p", texto: "Defina um tempo máximo entre o pedido e a entrega, compatível com o seu raio de atendimento. Para uma hamburgueria que entrega em até 5 km, algo entre 40 e 50 minutos costuma ser realista. Depois, acompanhe os pedidos que passam dessa meta enquanto ainda dá para agir, e não no dia seguinte." },
        { t: "p", texto: "Uma meta só funciona se for visível. O ideal é que o pedido mude de cor ou dispare um aviso quando estiver perto de atrasar, para que alguém priorize aquele lanche na chapa ou chame o próximo entregador livre." },
        { t: "h3", texto: "Separe o tempo de cozinha do tempo de rua" },
        { t: "p", texto: "Quando um pedido atrasa, a primeira pergunta é: atrasou na cozinha ou na rua? Registrar a hora em que o pedido ficou pronto e a hora em que saiu para entrega responde isso. Se o lanche fica 15 minutos parado no balcão, o problema é de expedição, e contratar mais um motoboy pode não resolver." },
      ],
    },
    {
      id: "saida-dos-motoboys",
      titulo: "4. Organize a saída dos motoboys",
      blocos: [
        { t: "p", texto: "Com os pedidos centralizados, a expedição fica mais simples. Algumas regras práticas:" },
        { t: "lista", itens: [
          "**Atribua o entregador no sistema**, não de boca. Assim todo mundo sabe com quem está cada pedido.",
          "**Agrupe por região**, mas com limite: dois pedidos no mesmo bairro podem sair juntos; segurar um lanche pronto por mais de 5 a 10 minutos esperando outro pedido costuma sair caro na qualidade.",
          "**Confira o pacote na saída**: número do pedido na embalagem, bebidas e molhos. Um pedido incompleto vira uma segunda viagem.",
          "**Defina quem atende o entregador** quando ele tem dúvida de endereço, para que ele não precise ligar para o balcão em pleno pico.",
        ] },
        { t: "p", texto: "Se você ainda está montando a equipe, o guia [como gerenciar entregadores próprios](/guias/como-gerenciar-entregadores-proprios) cobre escala, pagamento por entrega e acertos." },
        { t: "figura", figura: { src: "/img/guias/mapa-de-entregas.webp", alt: "Mapa do painel do Pitou com a posição dos entregadores e a lista de pedidos na rua", legenda: "Visão de mapa do painel: entregadores na rua e pedidos em andamento.", largura: 1400, altura: 758 } },
      ],
    },
    {
      id: "cliente-informado",
      titulo: "5. Mantenha o cliente informado",
      blocos: [
        { t: "p", texto: "Grande parte das ligações durante o pico é do cliente perguntando onde está o pedido. Cada ligação tira alguém do atendimento ou da expedição. A solução mais eficiente é enviar ao cliente um link onde ele acompanha a etapa do pedido e, quando o lanche sai, a posição do entregador no mapa." },
        { t: "p", texto: "Além de reduzir ligações, isso deixa o cliente pronto para receber: ele desce na hora certa, o entregador espera menos e a próxima entrega sai mais cedo. Veja mais detalhes em [como rastrear motoboys em tempo real](/guias/como-rastrear-motoboy-em-tempo-real)." },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "No Pitou, cada pedido gera um link que o cliente abre no navegador, sem instalar aplicativo. Ele vê a etapa, o entregador a caminho e um código de 4 dígitos que confirma a entrega na porta. No painel, os pedidos aparecem em lista, quadro ou mapa, com meta de tempo e alerta de atraso.", acao: "demo" },
      ],
    },
    {
      id: "depois-do-pico",
      titulo: "6. Revise a operação depois do pico",
      blocos: [
        { t: "p", texto: "Organizar as entregas não termina quando a chapa desliga. Uma revisão rápida no dia seguinte mostra onde melhorar:" },
        { t: "lista", itens: [
          "Quantos pedidos passaram da meta de tempo, e em quais horários.",
          "Tempo médio de entrega por entregador e por região.",
          "Pedidos cancelados ou devolvidos e o motivo.",
          "Quanto foi pago a cada entregador e quanto entrou de taxa de entrega.",
        ] },
        { t: "p", texto: "Com esses números, fica mais fácil decidir se vale ajustar o raio de entrega, rever a [taxa de entrega](/guias/como-calcular-taxa-de-entrega) ou reforçar a equipe só nos dias de maior movimento." },
      ],
    },
    {
      id: "checklist",
      titulo: "Checklist para começar esta semana",
      blocos: [
        { t: "lista", numerada: true, itens: [
          "Escreva as etapas do pedido e quem muda cada uma.",
          "Escolha um único lugar para registrar todos os pedidos.",
          "Padronize os dados mínimos (telefone, endereço com referência, valor, pagamento, troco).",
          "Defina a meta de tempo e combine o que fazer quando um pedido estiver perto de atrasar.",
          "Atribua cada pedido a um entregador antes de ele sair.",
          "Envie ao cliente um link de acompanhamento.",
          "Revise os números do pico no dia seguinte.",
        ] },
      ],
    },
  ],
  perguntas: [
    { q: "Quantos motoboys uma hamburgueria precisa?", a: "Depende do volume no pico e do raio de entrega. Uma conta inicial: divida o número de pedidos na hora mais movimentada pela quantidade de entregas que um entregador faz por hora no seu raio (muitas vezes entre 2 e 3). Se no pico saem 12 pedidos por hora e cada entregador faz 3, você precisa de 4 entregadores nesse horário." },
    { q: "Vale a pena agrupar entregas de hambúrguer?", a: "Vale quando os endereços são próximos e o segundo pedido fica pronto em poucos minutos. Segurar um lanche pronto por muito tempo para juntar com outro piora a qualidade e costuma gerar reclamação." },
    { q: "Preciso de um sistema para organizar as entregas?", a: "Uma planilha resolve no começo. Quando o volume cresce, um sistema que centraliza pedidos, mostra atrasos e envia link de acompanhamento ao cliente economiza tempo da equipe e reduz erros de entrega." },
  ],
  relacionados: ["como-gerenciar-entregadores-proprios", "como-rastrear-motoboy-em-tempo-real", "como-calcular-taxa-de-entrega"],
};

export default guia;
