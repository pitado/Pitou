import { db } from "../../../../lib/db";
import { coordinate, digits, fail, httpsUrl, money, ok, readJson, text } from "../../../../lib/http";
import { geocode } from "../../../../lib/orders";
import { withAccount } from "../../../../lib/panel";
import { validSlug } from "../../../../lib/slug";
import { pricing } from "../../../pricing";
import { monthlyAmount, updatePreapproval } from "../../../../lib/billing";
import { cleanTheme } from "../../../../lib/brand";
import { can } from "../../../../lib/roles";

export const runtime = "nodejs";

// Atualiza perfil, cashback, cardápio e entregadores adicionais. Só os campos enviados mudam.
export async function PATCH(req: Request) {
  return withAccount(req, async ({ establishment, user }) => {
    const body = await readJson(req);
    const sql = db();
    const eid = establishment.id;
    const sets: string[] = [];
    const args: unknown[] = [];
    const set = (column: string, value: unknown) => { args.push(value); sets.push(`${column}=$${args.length}`); };
    if (("extra_couriers" in body || "menu_enabled" in body) && !can(user.role, "owner"))
      return fail("Só o dono da conta pode mudar o plano (vagas e Menu Digital).", 403, { code: "forbidden" });

    if ("name" in body) {
      const name = text(body.name, 90);
      if (name.length < 2) return fail("Informe o nome do estabelecimento");
      set("name", name);
    }
    if ("phone" in body) set("phone", digits(body.phone) || null);
    if ("address" in body) {
      const address = text(body.address, 240);
      set("address", address || null);
      const given = coordinate(body.latitude, body.longitude);
      const current = await sql.query("SELECT address FROM establishments WHERE id=$1", [eid]);
      // Mantém o ponto do mapa se o endereço não mudou; se mudou, tenta geocodificar (Mapbox) ou limpa.
      if (given || (current[0]?.address || "") !== address) {
        const point = given ?? (address ? await geocode(address) : null);
        set("latitude", point?.lat ?? null);
        set("longitude", point?.lng ?? null);
      }
    }
    if ("slug" in body) {
      const slug = text(body.slug, 40).toLowerCase();
      if (!validSlug(slug)) return fail("Use de 3 a 40 letras minúsculas, números ou hífens no link do cardápio");
      const taken = await sql.query("SELECT 1 FROM establishments WHERE slug=$1 AND id<>$2", [slug, eid]);
      if (taken.length) return fail("Este link já está em uso por outro estabelecimento", 409);
      set("slug", slug);
    }
    if ("logo_url" in body) {
      const logo = body.logo_url ? httpsUrl(body.logo_url) : null;
      if (body.logo_url && !logo) return fail("O logo precisa ser um link https://");
      set("logo_url", logo);
    }
    if ("brand_color" in body) {
      const color = text(body.brand_color, 7);
      if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) return fail("Cor inválida");
      set("brand_color", color || null);
    }
    if ("theme" in body) {
      // A imagem de fundo só muda pelo envio de imagem; aqui mantém a que já está salva.
      const current = await sql.query("SELECT theme FROM establishments WHERE id=$1", [eid]);
      const saved = cleanTheme(current[0]?.theme);
      const next = { ...cleanTheme(body.theme), ...(saved.bg_image ? { bg_image: saved.bg_image } : {}) };
      set("theme", JSON.stringify(next));
    }
    if ("legal_name" in body || "document" in body || "contact_email" in body) {
      if (!can(user.role, "owner")) return fail("Só o dono da conta pode mudar os dados de cobrança.", 403, { code: "forbidden" });
      if ("legal_name" in body) set("legal_name", text(body.legal_name, 120) || null);
      if ("document" in body) {
        const doc = digits(body.document);
        if (doc && (!/^(\d{11}|\d{14})$/.test(doc) || /^(\d)\1+$/.test(doc))) return fail("CPF ou CNPJ inválido");
        set("document", doc || null);
      }
      if ("contact_email" in body) {
        const mail = text(body.contact_email, 160).toLowerCase();
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) return fail("E-mail de contato inválido");
        set("contact_email", mail || null);
      }
    }
    if ("customer_message" in body) set("customer_message", text(body.customer_message, 200) || null);
    if ("menu_description" in body) set("menu_description", text(body.menu_description, 300) || null);
    if ("menu_enabled" in body) set("menu_enabled", Boolean(body.menu_enabled));
    if ("delivery_target_minutes" in body) {
      const minutes = Number(body.delivery_target_minutes);
      if (!Number.isInteger(minutes) || minutes < 10 || minutes > 240) return fail("A meta de entrega deve ficar entre 10 e 240 minutos");
      set("delivery_target_minutes", minutes);
    }
    if ("cashback_percent" in body) {
      const pct = money(body.cashback_percent);
      if (pct === null || pct > 50) return fail("O cashback deve ficar entre 0% e 50%");
      set("cashback_percent", pct);
    }
    if ("cashback_min_order" in body) {
      const min = money(body.cashback_min_order);
      if (min === null) return fail("Valor mínimo inválido");
      set("cashback_min_order", min);
    }
    if ("extra_couriers" in body) {
      const extra = Number(body.extra_couriers);
      if (!Number.isInteger(extra) || extra < 0 || extra > 500) return fail("Quantidade de entregadores adicionais inválida");
      const active = await sql.query("SELECT count(*)::int AS n FROM couriers WHERE establishment_id=$1 AND active AND demo_session_id IS NULL", [eid]);
      if (Number(active[0].n) > pricing.includedCouriers + extra)
        return fail(`Você tem ${active[0].n} entregadores ativos. Desative alguns antes de reduzir as vagas.`, 409);
      set("extra_couriers", extra);
    }
    if (!sets.length) return fail("Nada para atualizar");
    if ("extra_couriers" in body || "menu_enabled" in body) {
      const locked=await sql.query(`SELECT 1 FROM establishments e WHERE id=$1 AND billing_method='pix' AND
        (paid_until>now() OR EXISTS(SELECT 1 FROM billing_pix b WHERE b.establishment_id=e.id AND b.status IN ('creating','pending')))`,[eid]);
      if (locked.length) return fail("O plano pago por Pix só pode ser alterado na próxima mensalidade.",409);
    }
    args.push(eid);
    const planChange="extra_couriers" in body || "menu_enabled" in body;
    const eidParam = args.length;
    const extraChange = "extra_couriers" in body;
    let capacityGuard = "";
    if (extraChange) {
      args.push(pricing.includedCouriers + Number(body.extra_couriers));
      capacityGuard = `AND (SELECT count(*) FROM couriers c WHERE c.establishment_id=$${eidParam} AND c.active AND c.demo_session_id IS NULL) <= $${args.length}`;
    }
    const update = sql.query(`UPDATE establishments SET ${sets.join(",")},updated_at=now() WHERE id=$${eidParam}
      ${planChange?"AND NOT (coalesce(billing_method,'')='pix' AND (coalesce(paid_until>now(),false) OR coalesce(subscription_status,'')='pix_pending'))":""}
      ${capacityGuard} RETURNING id`, args);
    const changed = extraChange
      ? (await sql.transaction([sql.query("SELECT id FROM establishments WHERE id=$1 FOR UPDATE", [eid]), update], { isolationLevel: "ReadCommitted" }))[1]
      : await update;
    if(!changed.length) {
      if (extraChange) {
        const active = await sql.query("SELECT count(*)::int AS n FROM couriers WHERE establishment_id=$1 AND active AND demo_session_id IS NULL", [eid]);
        if (Number(active[0].n) > pricing.includedCouriers + Number(body.extra_couriers))
          return fail(`Você tem ${active[0].n} entregadores ativos. Desative alguns antes de reduzir as vagas.`, 409);
      }
      return fail("O plano pago por Pix só pode ser alterado na próxima mensalidade.",409);
    }
    if ("extra_couriers" in body || "menu_enabled" in body) return ok({ ok: true, billing: await syncAmount(eid) });
    return ok({ ok: true });
  }, { permission: "manage" });
}

// Mudou entregadores adicionais ou Menu Digital: ajusta o valor da assinatura no Mercado Pago a partir da próxima cobrança.
async function syncAmount(eid: string): Promise<"updated" | "unchanged" | "failed"> {
  const sql = db();
  const rows = await sql.query("SELECT extra_couriers,menu_enabled,mp_preapproval_id,subscription_status,subscription_amount::float8 AS amount FROM establishments WHERE id=$1", [eid]);
  const e = rows[0];
  const amount = monthlyAmount(Number(e.extra_couriers), Boolean(e.menu_enabled));
  if (!e.mp_preapproval_id || e.subscription_status !== "authorized" || Number(e.amount) === amount) return "unchanged";
  try {
    await updatePreapproval(String(e.mp_preapproval_id), { auto_recurring: { transaction_amount: amount, currency_id: "BRL" } });
    await sql.query("UPDATE establishments SET subscription_amount=$2,subscription_updated_at=now() WHERE id=$1", [eid, amount]);
    return "updated";
  } catch (err) {
    console.error("mercadopago valor", err);
    return "failed";
  }
}
