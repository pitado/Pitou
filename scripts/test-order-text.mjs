import assert from "node:assert/strict";
import { register } from "node:module";
// lib/ usa imports sem extensão (padrão do Next): resolve "./x" para "./x.ts" ao rodar direto no Node.
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith(".") && !/\\.\\w+$/.test(s)) return next(s + ".ts", c); throw e; } }`));
const { parseOrderText } = await import("../lib/orderText.ts");

// 1. Mensagem gerada pelo cardápio digital do Pitou.
let p = parseOrderText(`Olá, Pizzaria do Zé! Quero fazer um pedido:
2x Pizza calabresa (R$ 90,00)
1x Coca 2L (R$ 14,00)
Total: R$ 104,00
Nome: Ana Claudia dos Santos
Endereço: Rua Castelo Branco, 1581 - Zona 7
Obs: Troco para 150`);
assert.equal(p.name, "Ana Claudia dos Santos");
assert.equal(p.destination, "Rua Castelo Branco, 1581 - Zona 7");
assert.equal(p.total, 104);
assert.equal(p.phone, null);
assert.match(p.notes, /2x Pizza calabresa/);
assert.match(p.notes, /Troco para 150/);

// 2. Copiado do WhatsApp Web, contato não salvo (o telefone vem no cabeçalho).
p = parseOrderText(`[21:30, 28/11/2026] +55 44 99876-5432: boa noite, quero 1 x-bacon e uma coca lata
[21:31, 28/11/2026] +55 44 99876-5432: meu nome é Carlos
[21:31, 28/11/2026] +55 44 99876-5432: entregar na Av. Brasil, 4500 apto 32
[21:31, 28/11/2026] +55 44 99876-5432: bairro Centro
[21:32, 28/11/2026] Pizzaria do Zé: Fica R$ 38,50 com a entrega
[21:32, 28/11/2026] +55 44 99876-5432: troco pra 50`, { ownNames: ["Pizzaria do Zé"] });
assert.deepEqual(p.items, ["1 x-bacon e uma coca lata"]);
assert.equal(p.phone, "44998765432");
assert.equal(p.name, "Carlos");
assert.equal(p.destination, "Av. Brasil, 4500 apto 32 - Centro");
assert.match(p.notes, /troco pra 50/);
assert.equal(p.total, null); // o valor veio da mensagem da loja, que foi ignorada

// 3. Contato salvo + conversa exportada do Android, com valor em "reais".
p = parseOrderText(`28/11/2026 21:40 - Maria Souza: Oi! 2 marmitas grandes
28/11/2026 21:40 - Maria Souza: Rua Néo Alves Martins 2200, Jardim Alvorada
28/11/2026 21:41 - Maria Souza: meu número 44 3025-1122
28/11/2026 21:41 - Maria Souza: vai ser 52 reais no pix`);
assert.equal(p.name, "Maria Souza");
assert.equal(p.phone, "4430251122");
assert.equal(p.destination, "Rua Néo Alves Martins 2200, Jardim Alvorada");
assert.equal(p.total, 52);
assert.match(p.notes, /pix/);

// 4. Formato de outros apps com rótulos e negrito do WhatsApp.
p = parseOrderText(`*Pedido #823*
*Cliente:* João Pedro
*Telefone:* (44) 98888-7777
*Endereço:* R. Pioneiro José, 77
*Bairro:* Vila Operária
*Complemento:* casa dos fundos
- 1x Açaí 500ml R$ 22,00
- 1x Adicional granola R$ 3,00
*Forma de pagamento:* Cartão na entrega`);
assert.equal(p.name, "João Pedro");
assert.equal(p.phone, "44988887777");
assert.equal(p.destination, "R. Pioneiro José, 77 - Vila Operária");
assert.equal(p.total, 25);
assert.match(p.notes, /casa dos fundos/);
assert.match(p.notes, /Cartão na entrega/);

assert.equal(p.paymentMethod, "cartao");

// 4b. Taxa de entrega separada do valor dos produtos, pix.
p = parseOrderText(`Nome: Bia
Endereço: Rua Santos Dumont, 900
2x X-Burger R$ 50,00
Taxa de entrega: R$ 6,00
Total: R$ 56,00
Pagamento: Pix`);
assert.equal(p.total, 50);
assert.equal(p.deliveryFee, 6);
assert.equal(p.paymentMethod, "pix");

// 5. "total ... troco" na mesma frase.
p = parseOrderText("total 59 então, troco pra 100");
assert.equal(p.total, 59);
assert.match(p.notes, /troco pra 100/);
assert.equal(p.changeFor, 100);
assert.equal(p.paymentMethod, "dinheiro");

// 6. Texto sem nada útil não inventa dados.
p = parseOrderText("ok, obrigado!");
assert.deepEqual([p.name, p.phone, p.destination, p.total], [null, null, null, null]);

console.log("Pedido pelo WhatsApp: leitura de mensagens aprovada");
