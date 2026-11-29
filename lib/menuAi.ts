import Anthropic from "@anthropic-ai/sdk";
import { runtimeEnv } from "./runtime-env";
import { normalizeItems, type ImportItem } from "./menuImport";

// Leitura de cardápio por IA (Claude): fotos, prints de outros apps, PDF ou texto bagunçado.
// Só funciona com o segredo ANTHROPIC_API_KEY no Worker. Sem ele, o painel usa a leitura de planilha/texto.

export type MenuFile = { media_type: string; data: string };

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const MAX_FILES = 6;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

export const menuAiEnabled = () => Boolean(runtimeEnv("ANTHROPIC_API_KEY"));

const SYSTEM = `Você transcreve cardápios de restaurantes brasileiros para cadastro em um sistema de pedidos.
Regras:
- Liste cada produto que o cliente pode pedir, na ordem em que aparece.
- name: nome do produto como está escrito (sem o preço). Se o mesmo produto tem tamanhos com preços diferentes (P/M/G, 300ml/500ml, broto/grande), crie um item por tamanho, com o tamanho no nome, por exemplo "Pizza Calabresa (Grande)".
- price: o preço em reais como número (25.9 para R$ 25,90). Use o preço com desconto se houver um riscado e outro atual. Se não houver preço legível, use null.
- category: a seção do cardápio onde o item está (ex.: "Lanches", "Bebidas"). Se não houver seções, deixe vazio.
- description: ingredientes ou descrição curta, se houver. Não invente nada que não esteja escrito.
- Ignore adicionais/complementos soltos, taxas de entrega, horários, endereço, avaliações e propagandas.
- Se a imagem não for um cardápio, devolva a lista vazia.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "price", "category", "description"],
        properties: {
          name: { type: "string" },
          price: { type: ["number", "null"] },
          category: { type: "string" },
          description: { type: "string" },
        },
      },
    },
  },
} as const;

export class MenuAiError extends Error {}

export async function readMenuWithAi(input: { text?: string; files?: MenuFile[] }): Promise<ImportItem[]> {
  const apiKey = runtimeEnv("ANTHROPIC_API_KEY");
  if (!apiKey) throw new MenuAiError("A leitura por foto ainda não está ligada neste Pitou.");
  const client = new Anthropic({ apiKey, baseURL: runtimeEnv("ANTHROPIC_BASE_URL") || undefined, maxRetries: 1, timeout: 120_000 });

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const f of input.files || []) {
    if (f.media_type === "application/pdf")
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.data } });
    else
      content.push({ type: "image", source: { type: "base64", media_type: f.media_type as (typeof IMAGE_TYPES)[number], data: f.data } });
  }
  if (input.text) content.push({ type: "text", text: `Texto do cardápio:\n\n${input.text}` });
  content.push({ type: "text", text: "Transcreva todos os produtos deste cardápio." });

  let response: Anthropic.Beta.BetaMessage;
  try {
    const stream = client.beta.messages.stream({
      model: runtimeEnv("PITOU_MENU_AI_MODEL") || "claude-opus-5-5",
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    response = await stream.finalMessage();
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new MenuAiError("Muitas leituras agora. Tente de novo em um minuto.");
    if (err instanceof Anthropic.BadRequestError) {
      console.error("menu-ai: pedido recusado", err.message);
      throw new MenuAiError("Não deu para ler esse arquivo. Tente uma foto mais nítida ou um PDF menor.");
    }
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("menu-ai: chave inválida");
      throw new MenuAiError("A leitura por foto está fora do ar. Use a planilha ou cole o texto.");
    }
    console.error("menu-ai", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    throw new MenuAiError("A leitura demorou ou falhou. Tente de novo.");
  }

  if (response.stop_reason === "refusal") throw new MenuAiError("Não deu para ler esse arquivo. Tente outra foto.");
  // Se um modelo recusou e outro continuou, só vale o texto depois do último bloco de troca.
  const lastSwitch = response.content.map(b => b.type).lastIndexOf("fallback");
  const text = response.content.slice(lastSwitch + 1).flatMap(b => b.type === "text" ? [b.text] : []).join("");
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch {
    if (response.stop_reason === "max_tokens") throw new MenuAiError("O cardápio é grande demais para uma vez só. Envie em partes.");
    throw new MenuAiError("A leitura veio incompleta. Tente de novo.");
  }
  return normalizeItems((parsed as { items?: unknown })?.items);
}
