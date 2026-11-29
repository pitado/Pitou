"use client";

import { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { api, brl } from "../components/client";

type Invoice = { id: string; method: "pix" | "card"; amount: number; status: string; date: string; coveredUntil: string | null };
const statusText: Record<string, string> = { paid: "Pago", pending: "Aguardando", failed: "Recusado", refunded: "Estornado" };
const day = (v: string) => new Date(v).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

/** Histórico de pagamentos da mensalidade (Pix e cartão). */
export default function InvoicesCard() {
  const [list, setList] = useState<Invoice[] | null>(null);
  const [cardError, setCardError] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ invoices: Invoice[]; cardError: boolean }>("/api/painel/billing/invoices")
      .then(r => { setList(r.invoices); setCardError(r.cardError); })
      .catch(err => setError((err as Error).message));
  }, []);

  return <div className="pt-card pt-stack">
    <h2><Receipt size={20} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Faturas e pagamentos</h2>
    {error && <p className="pt-error" role="alert">{error}</p>}
    {!list && !error && <p className="pt-muted">Carregando…</p>}
    {list && !list.length && <p className="pt-muted">Nenhum pagamento ainda. As mensalidades pagas por Pix ou cartão aparecem aqui.</p>}
    {list && list.length > 0 && <div className="pt-table-wrap"><table className="pt-table pt-table-cards">
      <thead><tr><th>Data</th><th>Forma</th><th>Situação</th><th>Período</th><th className="pt-num">Valor</th></tr></thead>
      <tbody>{list.map(i => <tr key={i.method + i.id}>
        <td data-label="Data">{day(i.date)}</td>
        <td data-label="Forma">{i.method === "pix" ? "Pix" : "Cartão"}</td>
        <td data-label="Situação"><span className={"pt-badge " + i.status}>{statusText[i.status] || i.status}</span></td>
        <td data-label="Período" className="pt-small pt-muted">{i.coveredUntil ? "Acesso até " + day(i.coveredUntil) : i.method === "card" ? "Mensal recorrente" : ""}</td>
        <td data-label="Valor" className="pt-num">{brl(i.amount)}</td>
      </tr>)}</tbody>
    </table></div>}
    {cardError && <p className="pt-small pt-muted">Não foi possível buscar as cobranças do cartão no Mercado Pago agora. Elas também aparecem no seu aplicativo do Mercado Pago.</p>}
    <p className="pt-small pt-muted">O comprovante de cada pagamento fica no aplicativo ou no e-mail do Mercado Pago do pagador.</p>
  </div>;
}
