import type { Metadata } from "next";

// Política de privacidade (exigida pela Play Store para o app Android e útil para o site).
const atualizada = "5 de dezembro de 2026";
const contato = "contato@pitou.com.br";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description: "Como o Pitou coleta, usa e protege os dados de estabelecimentos, entregadores e clientes, no site e no app Android.",
  alternates: { canonical: "/privacidade" },
};

export default function PrivacidadePage() {
  return <article className="lp-wrap gd-article">
    <header className="gd-head">
      <h1>Política de privacidade</h1>
      <p>Atualizada em {atualizada}. Vale para o site pitou.com.br e para o app Pitou para Android.</p>
    </header>
    <div className="gd-body">
      <h2>Quem somos</h2>
      <p>O Pitou é um sistema de gestão e acompanhamento de entregas para estabelecimentos (restaurantes, lanchonetes, lojas). O estabelecimento usa o painel; o entregador usa o link de entregas; o cliente acompanha o pedido no mapa. Dúvidas ou pedidos sobre seus dados: <a href={`mailto:${contato}`}>{contato}</a>.</p>

      <h2>Que dados tratamos</h2>
      <ul>
        <li><b>Conta do estabelecimento e da equipe:</b> nome, e-mail, senha (guardada só como código irreversível), telefone, endereço e dados de cobrança do estabelecimento.</li>
        <li><b>Pedidos:</b> nome, telefone e endereço de entrega do cliente, itens, valores e forma de pagamento, informados pelo estabelecimento ou pelo próprio cliente no cardápio.</li>
        <li><b>Localização do entregador:</b> somente enquanto ele tem uma entrega em rota e escolheu compartilhar. No app Android, o envio continua com a tela bloqueada e mostra um aviso fixo “Entrega em andamento”; para sozinho quando não há mais entrega em rota ou quando o entregador toca em Parar.</li>
        <li><b>Uso do site:</b> páginas visitadas e origem da visita (Google Analytics), apenas com o seu consentimento no aviso de cookies.</li>
      </ul>

      <h2>Para que usamos</h2>
      <ul>
        <li>Mostrar ao cliente e ao estabelecimento onde está a entrega e quanto falta para chegar.</li>
        <li>Confirmar a entrega com o código que o cliente vê na tela dele.</li>
        <li>Organizar pedidos, entregadores, histórico e relatórios do estabelecimento.</li>
        <li>Cobrar a assinatura do estabelecimento e prevenir fraudes.</li>
        <li>Melhorar o site e medir campanhas, quando houver consentimento.</li>
      </ul>
      <p>Não vendemos dados e não usamos a localização do entregador para publicidade.</p>

      <h2>Com quem compartilhamos</h2>
      <p>Só com serviços necessários para o Pitou funcionar, que tratam os dados em nosso nome: Cloudflare (hospedagem), Neon (banco de dados), Mercado Pago (pagamento da assinatura; os dados do cartão ficam com ele), Mapbox (mapas e rotas), Anthropic (leitura de foto ou PDF do cardápio, quando o estabelecimento usa essa função) e Google (Analytics, com consentimento). O estabelecimento vê os dados dos próprios pedidos e entregadores.</p>

      <h2>Por quanto tempo guardamos</h2>
      <p>A posição ao vivo do entregador é apagada quando a entrega termina; a última posição conhecida fica no cadastro dele para o painel do estabelecimento. Pedidos e conta ficam guardados enquanto o estabelecimento usa o Pitou e pelo prazo exigido por lei para registros fiscais e de cobrança.</p>

      <h2>Seus direitos</h2>
      <p>Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir acesso, correção, cópia ou exclusão dos seus dados, e retirar consentimentos. Clientes e entregadores também podem falar direto com o estabelecimento, que controla os dados dos próprios pedidos. Escreva para <a href={`mailto:${contato}`}>{contato}</a> e respondemos em até 15 dias.</p>

      <h2>Segurança</h2>
      <p>Toda comunicação usa conexão criptografada (HTTPS). Links de entregador e de acompanhamento são longos e aleatórios, podem ser desativados pelo estabelecimento a qualquer momento e não ficam visíveis em buscadores.</p>

      <h2>Mudanças</h2>
      <p>Se esta política mudar, a data no topo é atualizada. Mudanças importantes são avisadas no painel.</p>
    </div>
  </article>;
}
