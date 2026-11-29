import { db } from "../../../../../lib/db";
import { fail, ok, readJson, text } from "../../../../../lib/http";
import { IMAGE_TYPES, MAX_FILE_BYTES, MAX_FILES, MenuAiError, menuAiEnabled, readMenuWithAi, type MenuFile } from "../../../../../lib/menuAi";
import { MAX_IMPORT_ITEMS, normalizeItems, parseMenuText } from "../../../../../lib/menuImport";
import { withAccount } from "../../../../../lib/panel";

export const runtime = "nodejs";
const MAX_PRODUCTS = 300;

/** Diz ao painel se a leitura por foto/PDF está disponível. */
export async function GET(req: Request) {
  return withAccount(req, async () => ok({ ai: menuAiEnabled(), maxFiles: MAX_FILES, maxFileBytes: MAX_FILE_BYTES }), { permission: "manage" });
}

/**
 * Passo 1: lê o cardápio e devolve os itens para revisão. Não salva nada.
 * Corpo: { text } (planilha ou texto colado) e/ou { files: [{ media_type, data(base64) }] }.
 * { ai: true } pede a leitura por IA também para o texto.
 */
export async function POST(req: Request) {
  return withAccount(req, async () => {
    const body = await readJson(req);
    const pasted = text(body.text, 60_000);
    const files: MenuFile[] = [];
    if (Array.isArray(body.files)) {
      if (body.files.length > MAX_FILES) return fail(`Envie no máximo ${MAX_FILES} arquivos por vez.`);
      for (const raw of body.files) {
        const f = raw as Record<string, unknown>;
        const media_type = typeof f?.media_type === "string" ? f.media_type : "";
        const data = typeof f?.data === "string" ? f.data.replace(/^data:[^,]*,/, "") : "";
        if (!(IMAGE_TYPES as readonly string[]).includes(media_type) && media_type !== "application/pdf")
          return fail("Envie fotos (JPG, PNG, WEBP) ou PDF.");
        if (!data || !/^[A-Za-z0-9+/=]+$/.test(data)) return fail("Arquivo inválido.");
        if (data.length * 0.75 > MAX_FILE_BYTES) return fail("Arquivo grande demais (máximo 8 MB).");
        files.push({ media_type, data });
      }
    }
    if (!pasted && !files.length) return fail("Cole o cardápio ou escolha um arquivo.");

    // Planilha/texto sem pedir IA: leitura local, gratuita e instantânea.
    if (!files.length && !(body.ai === true && menuAiEnabled())) {
      const { items, source } = parseMenuText(pasted);
      if (!items.length) return fail(menuAiEnabled()
        ? "Não reconheci produtos nesse texto. Tente \"Ler com IA\"."
        : "Não reconheci produtos. Use uma linha por produto com o preço no fim, ou uma planilha com as colunas nome e preço.");
      return ok({ items, source });
    }
    if (!menuAiEnabled()) return fail("A leitura por foto ou PDF ainda não está ligada. Use a planilha ou cole o texto.", 501);
    try {
      const items = await readMenuWithAi({ text: pasted || undefined, files });
      if (!items.length) return fail("Não encontrei produtos nesse arquivo. Tente uma foto mais nítida do cardápio.");
      return ok({ items, source: "ia" });
    } catch (err) {
      if (err instanceof MenuAiError) return fail(err.message, 502);
      throw err;
    }
  }, { permission: "manage" });
}

/**
 * Passo 2: salva os itens revisados. Produto com o mesmo nome (e categoria) já cadastrado é atualizado
 * se update_existing=true; senão é pulado. Tudo numa única instrução, então ou entra tudo ou nada.
 */
export async function PUT(req: Request) {
  return withAccount(req, async ({ establishment }) => {
    const body = await readJson(req);
    const items = normalizeItems(body.items);
    if (!items.length) return fail("Nenhum produto para importar.");
    if (Array.isArray(body.items) && body.items.length > MAX_IMPORT_ITEMS) return fail(`Importe no máximo ${MAX_IMPORT_ITEMS} produtos por vez.`);
    const missing = items.findIndex(i => i.price === null);
    if (missing >= 0) return fail(`Falta o preço de "${items[missing].name}".`);
    const updateExisting = body.update_existing === true;

    const rows = await db().query(
      `WITH incoming AS (
         SELECT x.name, nullif(x.description,'') AS description, nullif(x.category,'') AS category, x.price,
                nullif(x.photo_url,'') AS photo_url, x.ord
         FROM jsonb_to_recordset($2::jsonb) AS x(name text, description text, category text, price numeric, photo_url text, ord int)
       ),
       matched AS (
         SELECT DISTINCT ON (i.ord) i.ord, p.id
         FROM incoming i JOIN menu_products p
           ON p.establishment_id=$1 AND lower(p.name)=lower(i.name) AND coalesce(lower(p.category),'')=coalesce(lower(i.category),'')
         ORDER BY i.ord, p.created_at
       ),
       room AS (
         SELECT greatest($4 - count(*), 0) AS free, coalesce(max(position),0) AS pos
         FROM menu_products WHERE establishment_id=$1
       ),
       fresh AS (
         SELECT DISTINCT ON (lower(i.name), coalesce(lower(i.category),'')) i.*
         FROM incoming i WHERE NOT EXISTS (SELECT 1 FROM matched m WHERE m.ord=i.ord)
         ORDER BY lower(i.name), coalesce(lower(i.category),''), i.ord
       ),
       updated AS (
         UPDATE menu_products p SET price=i.price, description=coalesce(i.description,p.description),
                photo_url=coalesce(i.photo_url,p.photo_url), updated_at=now()
         FROM matched m JOIN incoming i ON i.ord=m.ord
         WHERE $3 AND p.id=m.id AND (SELECT count(*) FROM fresh) <= (SELECT free FROM room)
         RETURNING p.id
       ),
       inserted AS (
         INSERT INTO menu_products(establishment_id,name,description,category,price,photo_url,available,position)
         SELECT $1, f.name, f.description, f.category, f.price, f.photo_url, true,
                room.pos + row_number() OVER (ORDER BY f.ord)
         FROM fresh f, room
         WHERE (SELECT count(*) FROM fresh) <= room.free
         RETURNING id
       )
       SELECT (SELECT count(*) FROM inserted)::int AS inserted,
              (SELECT count(*) FROM updated)::int AS updated,
              (SELECT count(*) FROM matched)::int AS matched,
              (SELECT count(*) FROM fresh)::int AS fresh,
              (SELECT free FROM room)::int AS free`,
      [establishment.id, JSON.stringify(items.map((i, ord) => ({ ...i, ord }))), updateExisting, MAX_PRODUCTS]);
    const r = rows[0] as { inserted: number; updated: number; matched: number; fresh: number; free: number };
    if (r.fresh > r.free) return fail(`O cardápio tem espaço para mais ${r.free} produtos (limite de ${MAX_PRODUCTS}). Desmarque alguns itens.`, 409);
    return ok({ inserted: r.inserted, updated: r.updated, skipped: r.matched - r.updated });
  }, { permission: "manage" });
}
