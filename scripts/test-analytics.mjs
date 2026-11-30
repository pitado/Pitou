import test from "node:test";
import assert from "node:assert/strict";
import { analyticsContext } from "../lib/analytics-context.mjs";

test("atribui divulgação pelo WhatsApp", () => {
  const fields = analyticsContext("https://pitou.com.br/?utm_source=whatsapp&utm_medium=social&utm_campaign=divulgacao", "");
  assert.equal(fields.campaign_source, "whatsapp");
  assert.equal(fields.campaign_medium, "social");
  assert.equal(fields.campaign_name, "divulgacao");
});
test("remove identificadores da URL, parâmetros livres, fragmentos e origem privada", () => {
  const fields = analyticsContext("https://pitou.com.br/entrega/segredo?email=privado&utm_campaign=pessoa#token", "https://painel.exemplo/conta");
  assert.deepEqual(fields, { page_title: "Outras páginas", page_location: "https://pitou.com.br/outras-paginas", page_referrer: "" });
});
test("preserva a origem social sem o caminho de referência", () => {
  assert.equal(analyticsContext("https://pitou.com.br/demo", "https://l.instagram.com/privado?q=123").page_referrer, "https://instagram.com/");
});
