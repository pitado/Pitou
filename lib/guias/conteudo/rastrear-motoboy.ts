import type { Guia } from "../tipos";

const guia: Guia = {
  slug: "como-rastrear-motoboy-em-tempo-real",
  titulo: "Como rastrear motoboys em tempo real",
  tituloSeo: "Como rastrear motoboys em tempo real no delivery",
  descricao: "Veja como acompanhar seus entregadores em tempo real: opções de rastreamento, o que mostrar ao cliente, privacidade do motoboy e como confirmar a entrega.",
  palavraChave: "rastrear motoboy em tempo real",
  variacoes: ["rastreamento de entregadores", "acompanhar entregador em tempo real", "rastrear entregas delivery", "app para rastrear motoboy", "localização do entregador"],
  categoria: "Operação",
  publicadoEm: "2026-11-29",
  atualizadoEm: "2026-11-29",
  resumo: "Rastrear motoboys em tempo real serve para três coisas: saber onde está cada entrega sem ligar para ninguém, avisar o cliente com precisão e ter um registro do que aconteceu quando algo dá errado. Hoje isso pode ser feito pelo celular do próprio entregador, sem rastreador instalado na moto, desde que a localização seja compartilhada só durante a entrega.",
  pontos: [
    "O jeito mais simples é usar o GPS do celular do entregador, compartilhado apenas enquanto ele está com um pedido.",
    "Compartilhar localização pelo WhatsApp funciona para um pedido, mas não escala: não mostra todos os entregadores num mapa só.",
    "Mostre ao cliente a etapa do pedido e o entregador a caminho por um link, sem exigir aplicativo.",
    "Combine o rastreamento com uma confirmação de entrega (código ou foto) para encerrar o pedido com segurança.",
    "Informe o entregador sobre quando e por que a localização é usada.",
  ],
  capa: {
    src: "/img/guias/mapa-de-entregas.webp",
    alt: "Painel do Pitou em modo mapa, com os entregadores na rua e a lista de pedidos ao lado",
    legenda: "Todos os entregadores em rota num único mapa, ao lado da lista de pedidos.",
    largura: 1400,
    altura: 758,
  },
  secoes: [
    {
      id: "para-que-serve",
      titulo: "Para que serve rastrear o entregador",
      blocos: [
        { t: "p", texto: "Em um delivery próprio, quem está no balcão costuma passar boa parte do pico respondendo duas perguntas: \"o pedido já saiu?\" e \"quanto tempo falta?\". O rastreamento em tempo real responde as duas sem ninguém precisar ligar para o motoboy enquanto ele pilota." },
        { t: "lista", itens: [
          "**Para o estabelecimento**: ver quem está livre, quem está a caminho e quem está parado há muito tempo num endereço.",
          "**Para o cliente**: acompanhar a chegada e estar pronto para receber, o que reduz o tempo de espera na porta.",
          "**Para resolver problemas**: quando o cliente diz que o pedido não chegou, há registro de quando o entregador esteve no endereço.",
        ] },
      ],
    },
    {
      id: "opcoes",
      titulo: "As opções de rastreamento, do mais simples ao mais completo",
      blocos: [
        { t: "tabela", legenda: "Formas de acompanhar entregadores", cabecalho: ["Opção", "Como funciona", "Bom para", "Limitação"], linhas: [
          ["Localização em tempo real do WhatsApp", "O motoboy compartilha a localização numa conversa", "Um ou dois entregadores", "Uma conversa por entregador; não vincula ao pedido"],
          ["Rastreador veicular na moto", "Equipamento instalado com chip", "Frota própria do estabelecimento", "Custo do aparelho e da mensalidade; não mostra o pedido"],
          ["Aplicativo de entregas de terceiros", "A plataforma escala e rastreia o entregador", "Quem terceiriza a entrega", "Você não controla a equipe nem os dados"],
          ["Sistema de gestão de entregas", "O entregador abre um link ou app no celular e compartilha o GPS enquanto está com o pedido", "Equipe própria, de 1 a dezenas de entregadores", "Depende do celular do entregador ter internet e GPS"],
        ] },
        { t: "p", texto: "Para restaurantes, lanchonetes e pizzarias com entregadores próprios, a última opção é a que melhor junta pedido e localização: você sabe não só onde está o motoboy, mas qual pedido ele está levando e em que etapa está." },
      ],
    },
    {
      id: "o-que-o-cliente-ve",
      titulo: "O que mostrar ao cliente",
      blocos: [
        { t: "p", texto: "O cliente não precisa ver a rota inteira do entregador. Precisa de informação suficiente para se organizar:" },
        { t: "lista", itens: [
          "A etapa atual: em preparo, saiu para entrega, chegando.",
          "O nome do entregador e, quando o pedido está em rota, a posição aproximada no mapa.",
          "Uma estimativa de chegada.",
          "Um botão para avisar que está pronto para receber ou para confirmar a própria localização, útil em condomínios e endereços difíceis.",
        ] },
        { t: "p", texto: "Prefira um link que abre no navegador. Pedir para o cliente instalar um aplicativo só para acompanhar um lanche é uma barreira que quase ninguém atravessa." },
        { t: "figura", figura: { src: "/img/guias/cliente-celular.webp", alt: "Tela do cliente no celular mostrando o pedido em preparo e as etapas da entrega", legenda: "Tela que o cliente abre pelo link: etapa do pedido e confirmação da localização.", largura: 600, altura: 1298, celular: true } },
      ],
    },
    {
      id: "privacidade",
      titulo: "Privacidade do entregador: rastreie a entrega, não a pessoa",
      blocos: [
        { t: "p", texto: "Localização é dado pessoal. Pela Lei Geral de Proteção de Dados (LGPD), ela deve ser usada para uma finalidade clara e informada. Na prática, para o delivery:" },
        { t: "lista", itens: [
          "Compartilhe a localização apenas enquanto o entregador está com um pedido em andamento.",
          "Explique ao entregador, por escrito, para que a localização é usada e quem vê.",
          "Não use o rastreamento para vigiar o entregador fora do horário de trabalho.",
          "Mostre ao cliente apenas o necessário para a entrega dele.",
        ] },
        { t: "dica", titulo: "Transparência gera adesão", texto: "Entregadores aceitam melhor o rastreamento quando veem o benefício para eles: menos ligações durante a rota, cliente esperando na porta e registro de que a entrega foi feita, caso alguém conteste." },
      ],
    },
    {
      id: "confirmar-entrega",
      titulo: "Feche o ciclo: confirme a entrega",
      blocos: [
        { t: "p", texto: "Saber que o entregador chegou ao endereço não é o mesmo que saber que o cliente recebeu. Para fechar o pedido com segurança, use uma confirmação na porta. A forma mais prática é um código curto que só o cliente tem e que o entregador digita para concluir. Isso evita entregas para a pessoa errada e disputas do tipo \"não recebi\"." },
        { t: "figura", figura: { src: "/img/guias/entregador-celular.webp", alt: "Tela do entregador no celular com compartilhamento de localização e dados do pedido", legenda: "Tela do entregador: localização compartilhada durante a entrega, endereço, valor a cobrar e atalhos para Waze e Google Maps.", largura: 600, altura: 1298, celular: true } },
        { t: "pitou", titulo: "Como o Pitou ajuda aqui", texto: "No Pitou, o entregador recebe um link no celular e compartilha a localização só quando sai com um pedido. O painel mostra todos no mapa, e o cliente acompanha por um link, sem baixar nada. Na porta, o cliente informa um código de 4 dígitos e o painel marca a entrega como verificada.", acao: "demo" },
      ],
    },
    {
      id: "como-implantar",
      titulo: "Como implantar o rastreamento sem complicar a equipe",
      blocos: [
        { t: "lista", numerada: true, itens: [
          "Escolha uma ferramenta que funcione no celular que o entregador já tem.",
          "Faça um teste com um entregador num dia de movimento fraco.",
          "Combine as regras: localização ligada durante o pedido, celular carregado, internet móvel ativa.",
          "Comece a enviar o link de acompanhamento para os clientes.",
          "Depois de duas semanas, compare o número de ligações e o tempo médio de entrega com o período anterior.",
        ] },
        { t: "p", texto: "Se você ainda está estruturando a equipe, leia também [como gerenciar entregadores próprios](/guias/como-gerenciar-entregadores-proprios) e [como organizar as entregas de uma hamburgueria](/guias/como-organizar-entregas-hamburgueria), que vale para qualquer delivery com pico de pedidos." },
      ],
    },
  ],
  perguntas: [
    { q: "Preciso instalar rastreador na moto do entregador?", a: "Não. Para acompanhar entregas, o GPS do celular do entregador é suficiente, desde que a ferramenta que você usa compartilhe a localização durante o pedido." },
    { q: "O cliente precisa baixar aplicativo para acompanhar o pedido?", a: "Não deveria. Um link aberto no navegador do celular é suficiente para mostrar a etapa do pedido e o entregador a caminho." },
    { q: "Posso rastrear o entregador o tempo todo?", a: "O recomendado é limitar o rastreamento ao período em que ele está com um pedido, com finalidade informada. Isso respeita a privacidade e está mais alinhado à LGPD." },
    { q: "O rastreamento funciona com internet fraca?", a: "A posição é atualizada sempre que o celular tem sinal. Em áreas sem cobertura, a atualização pausa e volta quando a conexão retorna; por isso vale combinar com o entregador manter a internet móvel ativa durante as entregas." },
  ],
  relacionados: ["como-gerenciar-entregadores-proprios", "como-organizar-entregas-hamburgueria", "delivery-proprio-ou-ifood"],
};

export default guia;
