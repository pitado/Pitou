"use client";

import { useState } from "react";
import { Check, Link2, Minus, Plus, RotateCcw, ShoppingBag } from "lucide-react";
import Art from "./Art";

// Cardápio de exemplo da página inicial: funciona como o menu de verdade (adicionar, ajustar, fazer o
// pedido), mas nada sai do navegador. O envio só mostra como o pedido chega ao painel da loja.

/** Fotos dos produtos de exemplo (o desenho fica por baixo, caso a foto não carregue). */
const products = [
  { id: "burger", name: "Smash burger", price: 28.9, tone: "yellow", photo: "https://images.pexels.com/photos/15226134/pexels-photo-15226134.jpeg?auto=compress&cs=tinysrgb&w=480" },
  { id: "juice", name: "Suco natural", price: 9.5, tone: "soft", photo: "https://images.pexels.com/photos/15560947/pexels-photo-15560947.jpeg?auto=compress&cs=tinysrgb&w=480" },
  { id: "fries", name: "Batata média", price: 14, tone: "coral", photo: "https://images.pexels.com/photos/13187600/pexels-photo-13187600.jpeg?auto=compress&cs=tinysrgb&w=480" },
] as const;
const payments = [["pix", "Pix"], ["dinheiro", "Dinheiro"], ["cartao", "Cartão"]] as const;
type Method = (typeof payments)[number][0];
type Sent = { code: string; count: number; total: number; method: string };

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;

export default function MenuDemo() {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [view, setView] = useState<"menu" | "checkout" | "sent">("menu");
  const [method, setMethod] = useState<Method>("pix");
  const [orders, setOrders] = useState(0);
  const [sent, setSent] = useState<Sent | null>(null);

  const lines = products.filter(p => qty[p.id]).map(p => ({ ...p, qty: qty[p.id] }));
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  const total = lines.reduce((sum, l) => sum + l.qty * l.price, 0);

  function change(id: string, delta: number) {
    const next = { ...qty, [id]: Math.max(0, (qty[id] || 0) + delta) };
    if (!next[id]) delete next[id];
    setQty(next);
    if (view === "checkout" && Object.keys(next).length === 0) setView("menu");
  }

  function send() {
    setSent({ code: `#${1045 + orders}`, count, total, method: payments.find(([id]) => id === method)![1] });
    setOrders(orders + 1);
    setQty({});
    setView("sent");
  }

  function again() {
    setSent(null);
    setView("menu");
  }

  if (view === "sent" && sent) return <div className="lp-menu-demo">
    <div className="lp-menu-success" role="status">
      <span className="lp-menu-check"><Check size={24} strokeWidth={3} aria-hidden="true" /></span>
      <b>Pedido enviado!</b>
      <p>Foi assim para o cliente. Do lado da loja, o pedido cai direto no painel, esperando confirmação.</p>
    </div>
    <div className="lp-menu-store">
      <small>No painel da loja</small>
      <div className="lp-menu-order">
        <b>{sent.code}</b>
        <span>{plural(sent.count)} · {brl.format(sent.total)} · {sent.method}</span>
        <em>Aguardando confirmação</em>
      </div>
    </div>
    <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm lp-btn-block" onClick={again}><RotateCcw size={16} aria-hidden="true" /> Fazer outro pedido</button>
    <small className="lp-menu-note">Teste: nenhum pedido foi enviado de verdade.</small>
  </div>;

  return <div className="lp-menu-demo">
    <span className="lp-menu-url"><Link2 size={14} aria-hidden="true" /> pitou.com.br/m/sua-loja</span>
    <ul className="lp-foods" aria-label="Exemplo de cardápio">
      {products.map(p => <li key={p.id} data-active={qty[p.id] ? "" : undefined}>
        <span className="lp-food-art" data-tone={p.tone}>
          <Art name={p.id} label={false} />
          <img src={p.photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        </span>
        <span><b>{p.name}</b><small>{brl.format(p.price)}</small></span>
        {qty[p.id]
          ? <span className="lp-qty" role="group" aria-label={`Quantidade de ${p.name}`}>
            <button type="button" aria-label={`Remover ${p.name}`} onClick={() => change(p.id, -1)}><Minus size={15} aria-hidden="true" /></button>
            <output>{qty[p.id]}</output>
            <button type="button" aria-label={`Adicionar mais ${p.name}`} onClick={() => change(p.id, 1)}><Plus size={15} aria-hidden="true" /></button>
          </span>
          : <button type="button" className="lp-add" aria-label={`Adicionar ${p.name}`} onClick={() => change(p.id, 1)}><Plus size={16} aria-hidden="true" /></button>}
      </li>)}
    </ul>

    {view === "menu" && (count === 0
      ? <p className="lp-menu-hint">Toque no + para montar um pedido de teste.</p>
      : <button type="button" className="lp-btn lp-btn-lime lp-btn-sm lp-btn-block" onClick={() => setView("checkout")}>
        <ShoppingBag size={18} aria-hidden="true" /> Ver pedido · {plural(count)} · {brl.format(total)}
      </button>)}

    {view === "checkout" && <form className="lp-menu-panel" onSubmit={event => { event.preventDefault(); send(); }}>
      <b>Seu pedido</b>
      <ul className="lp-menu-lines">
        {lines.map(l => <li key={l.id}><span>{l.qty}x {l.name}</span><span>{brl.format(l.qty * l.price)}</span></li>)}
        <li className="lp-menu-total"><span>Total</span><span aria-live="polite">{brl.format(total)}</span></li>
      </ul>
      <div className="lp-menu-pay" role="radiogroup" aria-label="Pagamento na entrega">
        {payments.map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={method === id} onClick={() => setMethod(id)}>{label}</button>)}
      </div>
      <button type="submit" className="lp-btn lp-btn-lime lp-btn-sm lp-btn-block"><ShoppingBag size={18} aria-hidden="true" /> Enviar pedido de teste</button>
      <button type="button" className="lp-menu-back" onClick={() => setView("menu")}>Voltar ao cardápio</button>
    </form>}
  </div>;
}
