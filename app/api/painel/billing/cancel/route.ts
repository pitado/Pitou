import { db } from "../../../../../lib/db";
import { fail, ok, readJson } from "../../../../../lib/http";
import { withAccount } from "../../../../../lib/panel";
import { getPreapproval, MercadoPagoError, syncPreapproval, updatePreapproval } from "../../../../../lib/billing";

export const runtime = "nodejs";

// Cancela a assinatura (sem fidelidade). O acesso continua até o fim do mês já pago.
export async function POST(req: Request) {
  return withAccount(req, async ({ establishment, user }) => {
    if (user.role !== "owner") return fail("Só o dono da conta pode cancelar a assinatura.", 403);
    const body=await readJson(req);
    const switching=body.switch_to_pix===true;
    const rows = await db().query("SELECT mp_preapproval_id,subscription_status,paid_until,billing_method FROM establishments WHERE id=$1", [establishment.id]);
    const id = rows[0]?.mp_preapproval_id;
    if (rows[0]?.billing_method==="pix") return fail("Use a opção de cancelar Pix para esta cobrança.",409);
    if (!id || rows[0].subscription_status === "cancelled") return fail("Não há assinatura ativa para cancelar.", 409);
    try {
      if(switching){
        if(rows[0].billing_method==="pix" || rows[0].subscription_status==="authorized" || (rows[0].paid_until && new Date(String(rows[0].paid_until)).getTime()>Date.now()))
          return fail("Existe um período pago ou assinatura ativa. Não será gerada outra cobrança.",409);
        const current=await getPreapproval(String(id));
        if(current.external_reference!==establishment.id || String(current.id)!==String(id)) return fail("Não foi possível confirmar a assinatura desta conta.",409);
        if(current.status==="authorized"){
          await syncPreapproval(current,"switch_pix_check");
          return fail("O pagamento por cartão já foi confirmado. Não será gerada outra cobrança.",409);
        }
        if(current.status==="cancelled"){
          await syncPreapproval(current,"switch_pix_check");
          return ok({status:"cancelled"});
        }
        if(!["pending","paused"].includes(current.status)) return fail("A situação do cartão ainda não foi confirmada. Verifique antes de trocar.",409);
      }
      const pre = await updatePreapproval(String(id), { status: "cancelled" });
      if(pre.status!=="cancelled" || String(pre.id)!==String(id) || (pre.external_reference && pre.external_reference!==establishment.id))
        return fail("O Mercado Pago ainda não confirmou o cancelamento.",502);
      const updated=await syncPreapproval({ ...pre, external_reference: pre.external_reference || establishment.id }, "cancel");
      if(!updated) return fail("A assinatura mudou. Atualize o painel antes de continuar.",409);
      return ok({ status: pre.status });
    } catch (err) {
      if (err instanceof MercadoPagoError) return fail("O Mercado Pago não confirmou o cancelamento. Tente novamente.", 502);
      throw err;
    }
  }, { allowUnpaid: true, permission: "owner" });
}
