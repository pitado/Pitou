"use client";

import { useId, useState } from "react";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (s: string) => {
  const n = Number(String(s).replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

function Campo({ label, value, onChange, sufixo, ajuda, passo = "0.01" }: { label: string; value: string; onChange: (v: string) => void; sufixo?: string; ajuda?: string; passo?: string }) {
  const id = useId();
  return <div className="gd-field">
    <label htmlFor={id}>{label}</label>
    <div className="gd-input">
      <input id={id} type="number" inputMode="decimal" min="0" step={passo} value={value} onChange={e => onChange(e.target.value)} aria-describedby={ajuda ? id + "-a" : undefined} />
      {sufixo && <span aria-hidden="true">{sufixo}</span>}
    </div>
    {ajuda && <small id={id + "-a"}>{ajuda}</small>}
  </div>;
}

/** Taxa de entrega: custo = pagamento do entregador + distância × 2 × custo por km + custo indireto. */
export function CalculadoraTaxa() {
  const [pagamento, setPagamento] = useState("6");
  const [porKm, setPorKm] = useState("0.5");
  const [indireto, setIndireto] = useState("0.8");
  const [distancia, setDistancia] = useState("4");
  const [arredondar, setArredondar] = useState("1");

  const custo = (km: number) => num(pagamento) + km * 2 * num(porKm) + num(indireto);
  const passo = num(arredondar) || 1;
  const taxa = (km: number) => Math.ceil(custo(km) / passo - 1e-9) * passo;
  const faixas: [number, number][] = [[0, 3], [3, 5], [5, 8], [8, 12]];

  return <div className="gd-calc" role="group" aria-label="Calculadora de taxa de entrega">
    <div className="gd-calc-fields">
      <Campo label="Pagamento ao entregador por entrega" sufixo="R$" value={pagamento} onChange={setPagamento} />
      <Campo label="Custo por km rodado" sufixo="R$" value={porKm} onChange={setPorKm} ajuda="Combustível e desgaste. Zero se já estiver no pagamento do entregador." />
      <Campo label="Custos indiretos por entrega" sufixo="R$" value={indireto} onChange={setIndireto} ajuda="Embalagem de entrega, bag, sistema e taxas, divididos pelas entregas do mês." />
      <Campo label="Distância até o cliente" sufixo="km" value={distancia} onChange={setDistancia} passo="0.1" />
      <div className="gd-field">
        <label htmlFor="gd-arred">Arredondar a taxa para</label>
        <div className="gd-input"><select id="gd-arred" value={arredondar} onChange={e => setArredondar(e.target.value)}><option value="0.5">R$ 0,50</option><option value="1">R$ 1,00</option><option value="2">R$ 2,00</option></select></div>
      </div>
    </div>
    <div className="gd-calc-result" aria-live="polite">
      <p className="gd-calc-big"><small>Custo estimado desta entrega</small><b>{brl(custo(num(distancia)))}</b></p>
      <p className="gd-calc-sub">Taxa mínima sugerida: <strong>{brl(taxa(num(distancia)))}</strong></p>
      <table className="gd-table gd-table-compact">
        <caption>Tabela por faixa de distância (custo calculado no limite de cada faixa)</caption>
        <thead><tr><th scope="col">Faixa</th><th scope="col">Custo até</th><th scope="col">Taxa sugerida</th></tr></thead>
        <tbody>{faixas.map(([de, ate]) => <tr key={ate}><td>{de === 0 ? `Até ${ate} km` : `${de} a ${ate} km`}</td><td>{brl(custo(ate))}</td><td><strong>{brl(taxa(ate))}</strong></td></tr>)}</tbody>
      </table>
    </div>
  </div>;
}

/** Custo por pedido: marketplace (comissão + taxa de pagamento + mensalidade) x canal próprio (pagamento + ferramentas + divulgação). */
export function CalculadoraCanal({ mensalidadePitou }: { mensalidadePitou: number }) {
  const [ticket, setTicket] = useState("60");
  const [pedidos, setPedidos] = useState("400");
  const [comissao, setComissao] = useState("12");
  const [taxaOnline, setTaxaOnline] = useState("3.2");
  const [mensalidade, setMensalidade] = useState("0");
  const [taxaPropria, setTaxaPropria] = useState("1.5");
  const [ferramentas, setFerramentas] = useState(String(mensalidadePitou));
  const [divulgacao, setDivulgacao] = useState("100");
  const [entregaExtra, setEntregaExtra] = useState("0");

  const t = num(ticket);
  const p = Math.max(1, num(pedidos));
  const app = t * (num(comissao) + num(taxaOnline)) / 100 + num(mensalidade) / p;
  const proprio = t * num(taxaPropria) / 100 + (num(ferramentas) + num(divulgacao)) / p + num(entregaExtra);
  const diferenca = app - proprio;

  return <div className="gd-calc" role="group" aria-label="Simulador de custo por pedido: marketplace e canal próprio">
    <div className="gd-calc-fields">
      <Campo label="Ticket médio" sufixo="R$" value={ticket} onChange={setTicket} />
      <Campo label="Pedidos por mês no canal" value={pedidos} onChange={setPedidos} passo="1" />
      <p className="gd-calc-group">Marketplace</p>
      <Campo label="Comissão" sufixo="%" value={comissao} onChange={setComissao} ajuda="Confira o percentual do seu plano." />
      <Campo label="Taxa sobre pagamento online" sufixo="%" value={taxaOnline} onChange={setTaxaOnline} />
      <Campo label="Mensalidade do plano (se houver)" sufixo="R$" value={mensalidade} onChange={setMensalidade} />
      <p className="gd-calc-group">Canal próprio</p>
      <Campo label="Taxa de pagamento (Pix, maquininha)" sufixo="%" value={taxaPropria} onChange={setTaxaPropria} />
      <Campo label="Ferramentas por mês" sufixo="R$" value={ferramentas} onChange={setFerramentas} ajuda="Sistema de pedidos e entregas, cardápio digital." />
      <Campo label="Divulgação por mês" sufixo="R$" value={divulgacao} onChange={setDivulgacao} />
      <Campo label="Custo extra de entrega por pedido" sufixo="R$" value={entregaExtra} onChange={setEntregaExtra} ajuda="Preencha só se, no app, a entrega é feita pela plataforma e no canal próprio você paga o entregador." />
    </div>
    <div className="gd-calc-result" aria-live="polite">
      <div className="gd-calc-pair">
        <p className="gd-calc-big"><small>Marketplace, por pedido</small><b>{brl(app)}</b></p>
        <p className="gd-calc-big"><small>Canal próprio, por pedido</small><b>{brl(proprio)}</b></p>
      </div>
      <p className="gd-calc-sub">{Math.abs(diferenca) < 0.005
        ? "Os dois canais custam o mesmo por pedido com esses números."
        : <>O {diferenca > 0 ? "canal próprio" : "marketplace"} custa <strong>{brl(Math.abs(diferenca))} a menos por pedido</strong>, cerca de <strong>{brl(Math.abs(diferenca) * p)} por mês</strong> com {p.toLocaleString("pt-BR")} pedidos.</>}</p>
      <p className="gd-calc-note">O custo do produto e, quando a entrega é sua nos dois canais, o do entregador são iguais nos dois lados e ficam fora da conta. A simulação não considera os clientes novos que o marketplace traz.</p>
    </div>
  </div>;
}
