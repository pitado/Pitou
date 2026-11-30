# Pitou — MVP de entregas

**Site:** [pitou.com.br](https://pitou.com.br).

Aplicação responsiva para **estabelecimento, motoboy e consumidor**, com Next.js 15, Cloudflare Workers/OpenNext, banco Neon PostgreSQL e mapas MapLibre/OpenFreeMap.

## O que o Pitou faz

- **Página inicial** (`/`): apresenta o Pitou e o plano comercial (valores em `app/pricing.ts`).
- **Conta do estabelecimento** (`/entrar`): cadastro e login com e-mail e senha. Cada estabelecimento vê só os próprios dados.
- **Painel** (`/painel`):
  - **Pedidos:** cria pedidos (cliente, telefone, endereço, valor, observações), atribui entregador, acompanha no mapa em tempo real, envia o link ao cliente pelo WhatsApp e conclui ou cancela.
  - **Histórico:** entregas concluídas e canceladas por período, entregador e busca, com totais de vendas, cashback e tempo médio.
  - **Entregadores:** até 5 no plano; vagas adicionais de R$ 50/mês. Cada entregador recebe um link próprio, que pode ser bloqueado ou trocado.
  - **Clientes e cashback:** porcentagem e pedido mínimo definidos pelo estabelecimento. O cliente, identificado pelo telefone, ganha saldo quando a entrega é concluída e pode usá-lo no próximo pedido. Cancelar um pedido devolve o saldo usado.
  - **Cardápio digital:** adicional de R$ 49,90/mês com logo, cor, produtos, fotos (por link https), preços e link exclusivo `/m/<endereço>`.
  - **Conta e plano:** dados do estabelecimento, ponto de saída no mapa e mensalidade calculada pelo plano.
- **Entregador** (`/entregador/<link>`): vê as entregas atribuídas, avança as etapas, abre Waze ou Google Maps, compartilha o GPS pelo navegador e vê um radar até o cliente.
- **Cliente** (`/acompanhar/<link>`): status, mapa com o entregador, previsão de chegada (com Mapbox), aviso de "pronto para receber" e saldo de cashback.
- **Código de entrega (Encontro):** quando o entregador marca a chegada ou está a até 300 m do destino, o cliente vê um radar de proximidade e um código de 4 dígitos. O entregador digita o código para concluir; depois de 5 erros ele fica bloqueado e o estabelecimento conclui pelo painel. O painel e o histórico mostram "Entrega verificada". O código é derivado do link do cliente com um segredo do servidor (`DELIVERY_CODE_SECRET`, opcional; sem ela usa `DATABASE_URL`), e as tentativas ficam em `delivery_updates`, então não há migração nova.
- **Demonstração** (`/demo`): continua com um pedido fictício salvo no navegador, incluindo o código de entrega, para quem quer ver o fluxo sem criar conta.

A cobrança da mensalidade ainda não é automática: o painel mostra o valor, e a cobrança é combinada fora do sistema.

## Banco de dados

O esquema fica em `db/`. Para aplicar as mudanças deste painel num banco que já tem as tabelas do MVP:

```bash
psql "$DATABASE_URL" -f db/migrations/001_painel_real.sql
psql "$DATABASE_URL" -f db/migrations/002_assinatura.sql
```

A migração só cria tabelas, colunas e índices, e pode ser executada mais de uma vez. `db/000_base.sql` reconstrói o esquema anterior para desenvolvimento local; não rode em produção.

## Mapas e previsão de chegada

- **MapLibre GL + OpenFreeMap** renderiza ruas, pontos e marcadores SVG de moto/destino, mesmo sem a chave Mapbox.
- **Mapbox Directions API** (`mapbox/driving-traffic`) calcula rota pelas ruas, distância restante e ETA para **automóvel**, com dados de trânsito onde disponíveis. Não representa tempo garantido nem rota exclusiva para motocicletas.
- O Worker consulta Mapbox **somente se** `MAPBOX_ACCESS_TOKEN` estiver configurado; a chave não é enviada ao navegador.
- As rotas solicitadas são vinculadas a um pedido identificável pelo seu token de acompanhamento ou a um número de etapa do simulador local; não existe proxy público para coordenadas arbitrárias. Há cache curto e controle de frequência no cliente.
- Em pedidos operacionais, a previsão por rota exige **posição recente do motoboy e destino georreferenciado**. O consumidor pode confirmar o ponto via localização do navegador. Sem estes dados, o mapa não inventa o ETA.
- Links externos Google Maps e Apple Maps continuam disponíveis.

Veja [como configurar o Mapbox](docs/maps-setup.md).

## Configuração do Cloudflare Worker

Worker `pitou`, GitHub branch `main`. Configure em **Settings → Variables and Secrets**:

| Variável | Tipo | Necessidade |
|---|---|---|
| `DATABASE_URL` | Secret | Obrigatório: contas, pedidos, GPS, cashback e cardápio no Neon |
| `DELIVERY_CODE_SECRET` | Secret | Opcional. Segredo para gerar os códigos de entrega. Trocar o valor muda os códigos das entregas em andamento |
| `PITOU_SIGNUP_CODE` | Secret | Opcional. Se definido, o cadastro de novos estabelecimentos exige este código de convite |
| `MAPBOX_ACCESS_TOKEN` | Secret | Opcional: rota, previsão de chegada e localização automática dos endereços |
| `MAPBOX_PUBLIC_TOKEN` | Variável | Opcional: token público `pk.` (restrito ao domínio) para desenhar o mapa com Mapbox; sem ele, usa OpenFreeMap |
| `MERCADOPAGO_ACCESS_TOKEN` | Secret | Assinatura mensal. `TEST-...` no sandbox, `APP_USR-...` em produção |
| `MERCADOPAGO_WEBHOOK_SECRET` | Secret | Assinatura secreta do webhook do Mercado Pago |
| `PITOU_ADMIN_EMAILS` | Variável | E-mails com acesso liberado sem pagar, separados por vírgula |
| `PITOU_TRIAL_DAYS` | Variável | Dias de teste grátis para contas novas (padrão 7; `0` desliga) |

Não publique nenhuma credencial. Habilitar faturamento no Mapbox depende de autorização específica do responsável pela conta. O sistema não ativa serviços pagos automaticamente.

Build: `npx opennextjs-cloudflare build`; deploy: `npx wrangler deploy`.

**Publicação automática:** o Worker `pitou` está ligado ao repositório pelo Cloudflare Workers Builds (Worker → Settings → Builds), que compila e publica a cada push em `main` com os comandos acima. O workflow `.github/workflows/deploy.yml` é uma alternativa: só publica se o secret `CLOUDFLARE_API_TOKEN` existir no repositório (sem ele, apenas avisa). Para não publicar duas vezes, use só um dos dois.

### Domínio pitou.com.br

O `wrangler.jsonc` publica o Worker como **Custom Domain** em `pitou.com.br` e `www.pitou.com.br` e mantém o endereço `pitou.miguellpitaa.workers.dev`; o `www` redireciona (301) para o endereço sem `www`.

1. Adicione `pitou.com.br` como site na conta Cloudflare (plano Free basta).
2. No Registro.br, troque os servidores DNS do domínio pelos dois nameservers indicados pela Cloudflare e aguarde a zona ficar **Active**.
3. Publique o Worker. A Cloudflare cria os registros DNS e o certificado TLS dos dois endereços automaticamente.

Enquanto a zona não estiver ativa na conta, o deploy com estas rotas falha. Nesse caso, conclua os passos 1 e 2 antes de publicar.

## Assinatura (Mercado Pago)

O painel só abre com acesso liberado: assinatura paga, teste grátis, e-mail em `PITOU_ADMIN_EMAILS` ou conta de cortesia (`UPDATE establishments SET billing_exempt=true WHERE ...`). Sem acesso, o painel mostra a tela de assinar e o cardápio público sai do ar; links de entregador e de acompanhamento continuam funcionando para terminar as entregas em andamento.

1. Em **Mercado Pago → Suas integrações**, crie uma aplicação e copie o *Access Token* (de teste primeiro) para `MERCADOPAGO_ACCESS_TOKEN`.
2. Em **Webhooks**, cadastre `https://pitou.com.br/api/billing/webhook`, marque o evento **Planos e assinaturas** e copie a assinatura secreta para `MERCADOPAGO_WEBHOOK_SECRET`.
3. Assinar cria uma assinatura mensal (`/preapproval`) com o valor do plano; o acesso só é liberado quando o Mercado Pago confirma. Mudar vagas ou o Menu Digital atualiza o valor; cancelar mantém o acesso até o fim do mês pago.

No sandbox, o e-mail do pagador precisa ser de um usuário de teste do Mercado Pago, e o pagamento usa cartões de teste.

## Auditoria e testes

A branch executa workflow no GitHub Actions: TypeScript, compilação Next.js e **smoke test do Worker ativo**. O teste funcional cria uma sessão **fictícia** no Neon, gera dois links, atribui motoboy, avança status, envia posição simulada, recebe confirmação do consumidor, conclui entrega e testa bloqueios de segurança. Ele não altera nem remove pedidos operacionais.

Execute manualmente:

```bash
npm install
npm run typecheck
npm run build
npm run test:smoke
```

Por padrão o smoke test usa `https://pitou.com.br` e, se o domínio ainda não responder, `https://pitou.miguellpitaa.workers.dev`. Use `TEST_BASE_URL` para direcionar os testes para outra instalação (no GitHub Actions, defina a variável de repositório `TEST_BASE_URL`).

O teste de ponta a ponta do painel cria contas e pedidos de teste, então roda só localmente ou numa branch de desenvolvimento do Neon:

```bash
E2E_BASE_URL=http://localhost:3000 node scripts/e2e-painel.mjs
```

O teste da assinatura (`scripts/e2e-assinatura.mjs`) roda contra um Mercado Pago falso local (`MERCADOPAGO_API_URL`) e um Postgres local; veja as variáveis no topo do arquivo.

O teste da importação de cardápio (`scripts/e2e-importar-cardapio.mjs`) cobre planilha, texto colado e gravação revisada; a parte de foto/PDF roda quando o servidor tem `ANTHROPIC_API_KEY` (pode ser uma chave falsa com `ANTHROPIC_BASE_URL` apontando para um servidor de teste).

## Importar cardápio

Na aba Cardápio digital, **Importar cardápio** traz o cardápio que o restaurante já tem em outro app ou no papel. Nada é salvo antes de o dono conferir e corrigir os itens.

- **Planilha ou texto**: CSV, células copiadas do Excel/Google Planilhas (cabeçalho com nome e preço) ou texto colado, um produto por linha. Lido no servidor sem custo.
- **Foto, print ou PDF**: até 6 arquivos, lidos pelo Claude. Precisa do segredo `ANTHROPIC_API_KEY` no Worker (`npx wrangler secret put ANTHROPIC_API_KEY`). Sem ele, a opção aparece desligada. `PITOU_MENU_AI_MODEL` troca o modelo (padrão `claude-opus-5-5`).
- Não buscamos o cardápio direto do link do iFood ou de outros apps: os termos desses apps proíbem coleta automática e as páginas mudam sem aviso. Prints da tela da própria loja funcionam como alternativa.
- Produto com o mesmo nome e categoria já cadastrado é atualizado (ou pulado, se o dono desmarcar). O limite de 300 produtos vale para a importação inteira: ou entra tudo, ou nada.

Para desenvolver sem acesso ao Neon, `NEON_LOCAL_ENDPOINT` aponta o driver para um servidor local compatível com o protocolo HTTP do Neon.

## Antes da produção

- A cobrança da mensalidade não é automática.
- O GPS do navegador depende de permissão e de a página estar aberta; rastreamento em segundo plano exige app nativo.
- Links de entregador e de cliente são acessos individuais: não os publique.
- Fotos e logo entram por link https; ainda não há upload de imagens.
- A recuperação de senha por e-mail exige a migração `009_password_reset.sql` e os segredos/configurações abaixo.
- Recomenda-se política de privacidade (LGPD), limite por IP/WAF e testes com aparelhos reais.

## Licença

Projeto proprietário. Todos os direitos reservados. Consulte [LICENSE](LICENSE).

## Recuperação de senha

Aplique `db/migrations/009_password_reset.sql` antes de publicar. Configure `RESEND_API_KEY` como segredo exclusivo do Pitou e `PITOU_EMAIL_FROM` como remetente de domínio verificado no Resend (ex.: `Pitou <nao-responda@pitou.com.br>`). Não reutilize chaves do Receitando. Links expiram em 30 minutos, são de uso único e revogam sessões anteriores. Configure limites de requisição adicionais no WAF conforme necessário.
