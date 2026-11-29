# Pedidos pelo WhatsApp

Como o pedido do cliente chega no Pitou, do mais simples ao mais automático.

## 1. Colar a conversa (pronto, sem conta externa)

No painel, em **Novo pedido**, o botão **Colar mensagem** (ou Ctrl+V em qualquer lugar da aba Pedidos no computador)
lê a conversa copiada do WhatsApp e preenche telefone, nome, endereço, valor, itens e troco. A leitura fica em
`lib/orderText.ts` e roda no navegador: nada é enviado a terceiros. Teste: `npm run test:pedidos-whatsapp`.

Entende:
- Cabeçalhos do WhatsApp Web/Desktop (`[21:30, 28/11/2026] Nome: ...`) e de conversas exportadas (Android e iPhone).
  Se o contato não está salvo, o telefone vem do cabeçalho. As mensagens do próprio estabelecimento são ignoradas.
- Mensagens com rótulos (`Nome:`, `Endereço:`, `Bairro:`, `Total:`, `Obs:`, `Pagamento:`), inclusive em negrito.
- Frases soltas: "meu nome é…", "entregar na Rua…, 123", "bairro…", "total 59", "troco pra 100", "quero 2 pizzas…".

O telefone do cliente recorrente puxa o nome e o **endereço do último pedido**; digitar parte do nome ou do telefone
mostra sugestões de clientes já atendidos.

## 2. Cardápio digital com mensagem pronta (pronto)

O carrinho do `/m/<slug>` pede nome, endereço e observação antes de abrir o WhatsApp (e lembra os dados no
celular do cliente). A mensagem sai no formato com rótulos, então colar no painel preenche 100% dos campos.

## 3. Pedido do cardápio cai direto no painel (pronto)

O carrinho do `/m/<slug>` envia o pedido para `POST /api/cardapio/<slug>/pedido`. Ele entra no painel como
**Pedidos do cardápio aguardando confirmação** (tabela `menu_orders`, migração 008), com alerta sonoro se o alerta
estiver ligado. **Aceitar** abre o Novo pedido já preenchido e, ao criar, o pedido normal nasce com número, cashback e
entregador; **Recusar** tira da fila e oferece avisar o cliente no WhatsApp. O preço vem sempre do cardápio, e há
limite por IP (5 em 10 min), por telefone (3 pendentes) e por loja (100 pendentes no dia). Depois de enviar, o cliente
pode avisar a loja pelo WhatsApp com o código do pedido. Teste: `scripts/e2e-pedidos-cardapio.mjs`.

## 4. WhatsApp Cloud API oficial (automático de verdade)

O número do estabelecimento fica conectado ao Pitou: cada mensagem recebida chega num webhook, o Pitou monta
o pedido (com a leitura do item 1) e o painel mostra para confirmar; o link de acompanhamento sai automático.

O que o dono da conta precisa fazer:
1. Conta no Meta Business (business.facebook.com) com o CNPJ, e verificação da empresa.
2. Criar um app em developers.facebook.com com o produto WhatsApp.
3. Um número de telefone dedicado: o número **não pode** continuar no app WhatsApp Business do celular ao mesmo
   tempo (ou usa o recurso de "coexistência", quando disponível para o número).
4. Gerar um token permanente (usuário do sistema) e cadastrar o webhook do Pitou.

Custo (cobrança por mensagem desde julho de 2025): responder o cliente dentro de 24 h da última mensagem dele é
grátis, inclusive mensagens de "utilidade" nessa janela. Fora da janela, templates de utilidade custam centavos e
os de marketing custam mais. Veja a tabela atual em
https://developers.facebook.com/docs/whatsapp/pricing.

Como o Pitou é multi-estabelecimento, o caminho escalável é virar "Tech Provider" da Meta e usar o Embedded
Signup, para cada cliente conectar o próprio número com poucos cliques.
