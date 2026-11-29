import type { Guia } from "../tipos";
import { pricing } from "../../../app/pricing";

const guia: Guia = {
  slug: "como-gerenciar-entregadores-proprios",
  titulo: "Como gerenciar entregadores próprios",
  tituloSeo: "Como gerenciar entregadores próprios no delivery",
  descricao: "Guia para montar e gerenciar uma equipe de entregadores próprios: contratação, formas de pagamento, escala, regras de entrega, acompanhamento e acertos.",
  palavraChave: "como gerenciar entregadores",
  variacoes: ["gestão de entregadores", "motoboy próprio restaurante", "como pagar motoboy por entrega", "controle de entregas motoboy", "equipe de entrega própria"],
  categoria: "Equipe",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Ter entregadores próprios dá controle sobre o tempo, o atendimento e o custo do delivery. Em troca, exige gestão: definir como cada um é pago, montar a escala, combinar regras claras e acompanhar as entregas sem depender de ligação. Este guia reúne o que funciona para restaurantes, lanchonetes, pizzarias e mercados de bairro.",
  pontos: [
    "Escolha um modelo de pagamento (por entrega, diária ou fixo) que combine com o seu volume.",
    "Monte a escala pelos horários de pico, com um entregador de reserva para os dias mais fortes.",
    "Escreva regras simples: conferência do pedido, cobrança, troco, conduta com o cliente.",
    "Acompanhe as entregas em tempo real e registre quem levou cada pedido.",
    "Faça os acertos a partir de um registro, não de memória.",
  ],
  capa: {
    src: "/img/guias/entregadores.webp",
    alt: "Aba Entregadores do Pitou com mapa da equipe, entregas do dia, tempo médio e valores a acertar",
    legenda: "Equipe de entrega no painel: quem está em rota, desempenho e valor a acertar.",
    largura: 1400,
    altura: 997,
  },
  secoes: [
    {
      id: "contratar",
      titulo: "Quem contratar e o que exigir",
      blocos: [
        { t: "p", texto: "Para entregas de moto, a profissão de motofretista é regulamentada pela Lei nº 12.009/2009, que exige, entre outros pontos, idade mínima de 21 anos, habilitação na categoria A há pelo menos dois anos, aprovação em curso especializado e uso de colete de segurança com faixas refletivas. Muitas cidades também exigem cadastro municipal. Confira as regras locais." },
        { t: "p", texto: "Além dos requisitos legais, vale observar:" },
        { t: "lista", itens: [
          "Conhecimento da região que você atende.",
          "Celular com internet e GPS, que hoje é a principal ferramenta de trabalho do entregador.",
          "Bag térmica em bom estado e moto com manutenção em dia.",
          "Postura no atendimento: ele é a única pessoa do seu estabelecimento que o cliente vê.",
        ] },
        { t: "dica", titulo: "Forma de contratação", texto: "Entregador com carteira assinada, autônomo ou MEI: cada formato tem obrigações e riscos trabalhistas diferentes. Converse com o seu contador antes de definir o modelo, especialmente se o entregador trabalhar com horário fixo e exclusividade." },
      ],
    },
    {
      id: "pagamento",
      titulo: "Formas de pagar os entregadores",
      blocos: [
        { t: "tabela", legenda: "Modelos de pagamento de entregadores", cabecalho: ["Modelo", "Como funciona", "Bom para", "Cuidado"], linhas: [
          ["Por entrega", "Valor fixo por entrega, às vezes por faixa de distância", "Volume variável; reforço no pico", "Entregador pode recusar entregas longas"],
          ["Diária + por entrega", "Valor para estar disponível no turno e um adicional por entrega", "Equipe fixa nos dias de maior movimento", "Custo existe mesmo com pouco pedido"],
          ["Fixo mensal", "Salário com encargos", "Volume alto e constante", "Exige formalização e gestão de jornada"],
        ] },
        { t: "p", texto: "Seja qual for o modelo, combine por escrito o valor, o que está incluso (combustível, por exemplo) e o dia do acerto. Use o custo por entrega para definir a sua [taxa de entrega](/guias/como-calcular-taxa-de-entrega)." },
      ],
    },
    {
      id: "escala",
      titulo: "Monte a escala pelo movimento",
      blocos: [
        { t: "p", texto: "Olhe o número de pedidos por hora em cada dia da semana. Um entregador faz, em média, de 2 a 3 entregas por hora num raio urbano de até 5 km, dependendo do trânsito. Com isso, você estima quantos entregadores precisa em cada turno:" },
        { t: "p", texto: "**Entregadores no turno = pedidos na hora de pico ÷ entregas por entregador por hora**" },
        { t: "p", texto: "Exemplo: sexta, das 19h às 21h, saem 15 pedidos por hora; cada entregador faz 3 por hora. São 5 entregadores nesse horário. Na terça, com 6 pedidos por hora, 2 entregadores bastam." },
        { t: "dica", titulo: "Tenha uma reserva", texto: "Mantenha um ou dois contatos de entregadores que topam cobrir faltas ou picos inesperados, pagos por entrega. É mais barato do que deixar alguém fixo sem pedido." },
      ],
    },
    {
      id: "regras",
      titulo: "Combine regras simples e por escrito",
      blocos: [
        { t: "p", texto: "Regras claras evitam a maior parte dos conflitos. Uma lista curta, impressa perto da expedição, costuma funcionar melhor do que um manual:" },
        { t: "lista", itens: [
          "Conferir o pedido na saída: número, itens, bebidas, molhos.",
          "Levar troco e a maquininha quando o pagamento for na entrega.",
          "Avisar no sistema quando sair e quando chegar.",
          "Não entregar sem confirmar com o cliente (por exemplo, com o código de entrega).",
          "Prestar contas do dinheiro recebido no fim do turno.",
          "Em caso de problema, chamar o responsável combinado, e não o primeiro que atender.",
        ] },
      ],
    },
    {
      id: "acompanhar",
      titulo: "Acompanhe sem ficar ligando",
      blocos: [
        { t: "p", texto: "Ligar para um motoboy em rota é perigoso e atrasa a entrega. O ideal é que a etapa e a localização dele apareçam no seu painel, atualizadas pelo próprio celular do entregador enquanto ele está com o pedido. Veja as opções em [como rastrear motoboys em tempo real](/guias/como-rastrear-motoboy-em-tempo-real)." },
        { t: "p", texto: "Acompanhe também alguns indicadores por entregador, de forma justa e com contexto: entregas por turno, tempo médio de entrega e entregas confirmadas pelo cliente. Eles servem para reconhecer quem se destaca e para identificar onde a operação trava, não para punir quem pegou os endereços mais longe." },
        { t: "figura", figura: { src: "/img/guias/entregador-celular.webp", alt: "Tela do entregador no celular com o pedido, o endereço, o valor a cobrar e o botão para sair para a entrega", legenda: "O entregador vê o pedido, o valor a cobrar e abre a rota no Waze ou no Google Maps.", largura: 600, altura: 1298, celular: true } },
      ],
    },
    {
      id: "acertos",
      titulo: "Faça acertos a partir de um registro",
      blocos: [
        { t: "p", texto: "O acerto é o momento mais sensível da relação com o entregador. Para que seja rápido e sem discussão:" },
        { t: "lista", numerada: true, itens: [
          "Registre cada entrega com o entregador responsável no momento em que ele sai.",
          "Use o valor por entrega combinado com cada um.",
          "No dia do acerto, gere a lista de entregas desde o último pagamento.",
          "Desconte o dinheiro de pedidos recebidos em espécie, se for o caso.",
          "Marque o acerto como pago, para que as próximas entregas comecem de zero.",
        ] },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: `No Pitou, você cadastra cada entregador com o valor que paga por entrega. Ele recebe um link para trabalhar pelo celular, sem instalar nada, e o painel mostra quem está em rota, entregas do dia, tempo médio e quanto há para acertar desde o último pagamento. O plano inclui até ${pricing.includedCouriers} entregadores.`, acao: "demo" },
      ],
    },
    {
      id: "manter-a-equipe",
      titulo: "Como manter uma boa equipe",
      blocos: [
        { t: "lista", itens: [
          "Pague em dia e com transparência: o entregador deve conseguir conferir as próprias entregas.",
          "Distribua os pedidos de forma justa, alternando entregas curtas e longas.",
          "Ofereça um lugar para esperar entre as entregas, com água e tomada para o celular.",
          "Reconheça quem entrega bem: um bônus por noite sem atraso custa pouco e muda o clima.",
        ] },
        { t: "p", texto: "Uma equipe estável conhece os endereços, os clientes e o seu jeito de trabalhar, e isso aparece direto no tempo de entrega. Para o restante do fluxo, veja [como organizar as entregas de uma hamburgueria](/guias/como-organizar-entregas-hamburgueria)." },
      ],
    },
  ],
  perguntas: [
    { q: "Quanto pagar por entrega ao motoboy?", a: "Varia muito por cidade e distância. Pesquise o valor praticado na sua região, considere quem paga o combustível e defina valores por faixa de distância. O importante é que o valor seja combinado por escrito e que a taxa de entrega cobrada do cliente cubra esse custo." },
    { q: "Entregador próprio precisa ter carteira assinada?", a: "Depende de como o trabalho é organizado. Horário fixo, subordinação e exclusividade podem caracterizar vínculo empregatício. Consulte um contador ou advogado trabalhista para escolher o formato adequado." },
    { q: "Como saber quantas entregas cada motoboy fez?", a: "Registrando o entregador em cada pedido no momento da saída. Um sistema de gestão de entregas faz isso automaticamente e soma as entregas desde o último acerto." },
    { q: "Quantos entregadores preciso?", a: "Divida o número de pedidos na hora de pico pela quantidade de entregas que um entregador faz por hora no seu raio (em geral entre 2 e 3)." },
  ],
  relacionados: ["como-rastrear-motoboy-em-tempo-real", "como-reduzir-custos-com-delivery", "como-calcular-taxa-de-entrega"],
};

export default guia;
