"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import { brl, whatsappUrl } from "../../components/client";
import PitouLogo from "../../components/PitouLogo";

export type MenuProduct = { id: string; name: string; description: string | null; category: string | null; price: number; photo_url: string | null };

export default function MenuView({ products, whatsapp, name }: { products: MenuProduct[]; whatsapp: string | null; name: string }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const categories = useMemo(() => Array.from(new Set(products.map(p => p.category || "Outros"))), [products]);
  const items = products.filter(p => cart[p.id]);
  const total = items.reduce((s, p) => s + p.price * cart[p.id], 0);
  const count = items.reduce((s, p) => s + cart[p.id], 0);
  const change = (id: string, d: number) => setCart(c => { const n = Math.max(0, (c[id] || 0) + d); const next = { ...c, [id]: n }; if (!n) delete next[id]; return next; });
  const [checkout, setCheckout] = useState(false);
  const slug = (c: string) => "cat-" + c.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase();

  return <div className="pt-menu-body">
    {categories.length > 1 && <nav className="pt-menu-cats" aria-label="Categorias">{categories.map(c => <a key={c} href={"#" + slug(c)}>{c}</a>)}</nav>}
    {products.length === 0 && <div className="pt-card pt-empty">O cardápio está sendo preparado. Volte em breve!</div>}
    {categories.map(c => <section key={c} id={slug(c)} className="pt-stack" style={{ scrollMarginTop: 60 }}>
      <h2>{c}</h2>
      <div className="pt-products">
        {products.filter(p => (p.category || "Outros") === c).map(p => <article key={p.id} className="pt-product">
          {p.photo_url && <img src={p.photo_url} alt={p.name} loading="lazy" />}
          <div className="pt-product-info">
            <h3>{p.name}</h3>
            {p.description && <p>{p.description}</p>}
            <div className="pt-between">
              <span className="pt-price">{brl(p.price)}</span>
              {whatsapp && (cart[p.id]
                ? <span className="pt-qty"><button className="pt-icon-btn" aria-label={"Remover " + p.name} onClick={() => change(p.id, -1)}><Minus size={16} /></button>{cart[p.id]}<button className="pt-icon-btn" aria-label={"Adicionar " + p.name} onClick={() => change(p.id, 1)}><Plus size={16} /></button></span>
                : <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => change(p.id, 1)}><Plus size={15} /> Adicionar</button>)}
            </div>
          </div>
        </article>)}
      </div>
    </section>)}
    {whatsapp && count > 0 && <div className="pt-cart-bar">
      <button className="pt-btn pt-btn-block pt-btn-green" style={{ minHeight: 52 }} onClick={() => setCheckout(true)}>
        <ShoppingBag size={18} /> Fazer pedido · {count} {count === 1 ? "item" : "itens"} · {brl(total)}
      </button>
    </div>}
    {whatsapp && checkout && <Checkout whatsapp={whatsapp} name={name} lines={items.map(p => `${cart[p.id]}x ${p.name} (${brl(p.price * cart[p.id])})`)}
      total={total} onClose={() => setCheckout(false)} />}
    <p className="pt-footer-note">Cardápio digital por <a href="/" aria-label="Pitou"><PitouLogo size={18} /></a></p>
  </div>;
}

const SAVED = "pitou-checkout";
type Saved = { customer: string; address: string };

/** Antes de abrir o WhatsApp, pede nome e endereço: a mensagem sai num formato que o painel do Pitou lê sozinho. */
function Checkout({ whatsapp, name, lines, total, onClose }: { whatsapp: string; name: string; lines: string[]; total: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  useEffect(() => {
    ref.current?.showModal();
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) || "null") as Saved | null;
      if (saved) { setCustomer(saved.customer || ""); setAddress(saved.address || ""); }
    } catch { /* sem armazenamento: a pessoa digita */ }
  }, []);
  const message = [
    `Olá, ${name}! Quero fazer um pedido:`, ...lines, `Total: ${brl(total)}`,
    customer.trim() && `Nome: ${customer.trim()}`,
    address.trim() && `Endereço: ${address.trim()}`,
    notes.trim() && `Obs: ${notes.trim()}`,
  ].filter(Boolean).join("\n");
  function send() {
    try { localStorage.setItem(SAVED, JSON.stringify({ customer: customer.trim(), address: address.trim() })); } catch { /* opcional */ }
    window.open(whatsappUrl(whatsapp, message), "_blank", "noopener");
    ref.current?.close();
  }
  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <form onSubmit={ev => { ev.preventDefault(); send(); }}>
      <div className="pt-between"><h2>Seu pedido</h2><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={18} /></button></div>
      <ul className="pt-checkout-items">{lines.map(l => <li key={l}>{l}</li>)}<li><b>Total: {brl(total)}</b></li></ul>
      <label className="pt-field"><span>Seu nome</span><input required minLength={2} maxLength={90} autoComplete="name" value={customer} onChange={ev => setCustomer(ev.target.value)} /></label>
      <label className="pt-field"><span>Endereço de entrega</span><input required minLength={5} maxLength={200} autoComplete="street-address" placeholder="Rua, número, bairro" value={address} onChange={ev => setAddress(ev.target.value)} /></label>
      <label className="pt-field"><span>Observações (opcional)</span><input maxLength={200} placeholder="Troco, ponto de referência, sem cebola…" value={notes} onChange={ev => setNotes(ev.target.value)} /></label>
      <button className="pt-btn pt-btn-block pt-btn-green" style={{ minHeight: 52 }}><ShoppingBag size={18} /> Enviar pedido pelo WhatsApp</button>
      <p className="pt-small pt-muted" style={{ textAlign: "center" }}>Abrimos o WhatsApp com a mensagem pronta. É só tocar em enviar.</p>
    </form>
  </dialog>;
}
