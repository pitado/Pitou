"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { brl, whatsappUrl } from "../../components/client";
import PitouLogo from "../../components/PitouLogo";

export type MenuProduct = { id: string; name: string; description: string | null; category: string | null; price: number; photo_url: string | null };

export default function MenuView({ products, whatsapp, name, slug: menuSlug }: { products: MenuProduct[]; whatsapp: string | null; name: string; slug: string }) {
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
              {(cart[p.id]
                ? <span className="pt-qty"><button className="pt-icon-btn" aria-label={"Remover " + p.name} onClick={() => change(p.id, -1)}><Minus size={16} /></button>{cart[p.id]}<button className="pt-icon-btn" aria-label={"Adicionar " + p.name} onClick={() => change(p.id, 1)}><Plus size={16} /></button></span>
                : <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => change(p.id, 1)}><Plus size={15} /> Adicionar</button>)}
            </div>
          </div>
        </article>)}
      </div>
    </section>)}
    {count > 0 && <div className="pt-cart-bar">
      <button className="pt-btn pt-btn-block pt-btn-green" style={{ minHeight: 52 }} onClick={() => setCheckout(true)}>
        <ShoppingBag size={18} /> Fazer pedido · {count} {count === 1 ? "item" : "itens"} · {brl(total)}
      </button>
    </div>}
    {checkout && <Checkout whatsapp={whatsapp} name={name} slug={menuSlug} cart={items.map(p => ({ id: p.id, name: p.name, qty: cart[p.id], price: p.price }))}
      total={total} onClose={() => setCheckout(false)} onSent={() => setCart({})} />}
    <p className="pt-footer-note">Cardápio digital por <a href="/" aria-label="Pitou"><PitouLogo size={18} /></a></p>
  </div>;
}

const SAVED = "pitou-checkout";
type Saved = { customer: string; phone: string; address: string };
type CartLine = { id: string; name: string; qty: number; price: number };
const payLabel: Record<string, string> = { pix: "Pix", dinheiro: "Dinheiro", cartao: "Cartão" };

/**
 * Finaliza o pedido: ele cai direto no painel da loja como "aguardando confirmação".
 * Depois o cliente pode avisar pelo WhatsApp. Se o envio falhar, o WhatsApp vira o caminho principal.
 */
function Checkout({ whatsapp, name, slug, cart, total, onClose, onSent }: {
  whatsapp: string | null; name: string; slug: string; cart: CartLine[]; total: number; onClose: () => void; onSent: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [customer, setCustomer] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [method, setMethod] = useState("");
  const [changeFor, setChangeFor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ code: string } | null>(null);
  useEffect(() => {
    ref.current?.showModal();
    try {
      const saved = JSON.parse(localStorage.getItem(SAVED) || "null") as Saved | null;
      if (saved) { setCustomer(saved.customer || ""); setPhoneNumber(saved.phone || ""); setAddress(saved.address || ""); }
    } catch { /* sem armazenamento: a pessoa digita */ }
  }, []);
  const lines = cart.map(l => `${l.qty}x ${l.name} (${brl(l.price * l.qty)})`);
  const message = (code?: string) => [
    code ? `Olá, ${name}! Acabei de fazer o pedido ${code} pelo cardápio:` : `Olá, ${name}! Quero fazer um pedido:`, ...lines, `Total: ${brl(total)}`,
    customer.trim() && `Nome: ${customer.trim()}`,
    address.trim() && `Endereço: ${address.trim()}`,
    method && `Pagamento: ${payLabel[method]}${method === "dinheiro" && changeFor.trim() ? `, troco para ${changeFor.trim()}` : ""}`,
    notes.trim() && `Obs: ${notes.trim()}`,
  ].filter(Boolean).join("\n");

  async function send() {
    setBusy(true); setError("");
    try { localStorage.setItem(SAVED, JSON.stringify({ customer: customer.trim(), phone: phoneNumber.trim(), address: address.trim() })); } catch { /* opcional */ }
    try {
      const res = await fetch(`/api/cardapio/${slug}/pedido`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer_name: customer, customer_phone: phoneNumber, destination: address, notes, payment_method: method || undefined, change_for: changeFor, items: cart.map(l => ({ id: l.id, qty: l.qty })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(String(data.error || "Não foi possível enviar o pedido."));
      setSent({ code: String(data.code) });
      onSent();
    } catch (err) {
      setError((err as Error).message + (whatsapp ? " Você pode enviar pelo WhatsApp." : ""));
    } finally { setBusy(false); }
  }

  if (sent) return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <div className="pt-dialog-body" style={{ textAlign: "center" }}>
      <span className="pt-sent-icon"><Check size={28} aria-hidden="true" /></span>
      <h2>Pedido enviado!</h2>
      <p className="pt-muted">{name} recebeu seu pedido <b>{sent.code}</b> e vai confirmar em instantes. Quando sair para entrega, você recebe o link para acompanhar.</p>
      {whatsapp && <a className="pt-btn pt-btn-block pt-btn-green" style={{ minHeight: 52 }} target="_blank" rel="noreferrer" href={whatsappUrl(whatsapp, message(sent.code))}><MessageCircle size={18} /> Avisar a loja pelo WhatsApp</a>}
      <button className="pt-btn pt-btn-light pt-btn-block" onClick={() => ref.current?.close()}>Fechar</button>
    </div>
  </dialog>;

  return <dialog ref={ref} className="pt-dialog" onClose={onClose}>
    <form onSubmit={ev => { ev.preventDefault(); send(); }}>
      <div className="pt-between"><h2>Seu pedido</h2><button type="button" className="pt-icon-btn" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={18} /></button></div>
      <ul className="pt-checkout-items">{lines.map(l => <li key={l}>{l}</li>)}<li><b>Total: {brl(total)}</b></li></ul>
      <label className="pt-field"><span>Seu nome</span><input required minLength={2} maxLength={90} autoComplete="name" value={customer} onChange={ev => setCustomer(ev.target.value)} /></label>
      <label className="pt-field"><span>Seu WhatsApp</span><input required inputMode="tel" autoComplete="tel" placeholder="(44) 99999-0000" value={phoneNumber} onChange={ev => setPhoneNumber(ev.target.value)} /></label>
      <label className="pt-field"><span>Endereço de entrega</span><input required minLength={5} maxLength={200} autoComplete="street-address" placeholder="Rua, número, bairro" value={address} onChange={ev => setAddress(ev.target.value)} /></label>
      <div className="pt-field"><span>Pagamento na entrega</span>
        <div className="pt-chips" role="radiogroup" aria-label="Forma de pagamento">
          {Object.entries(payLabel).map(([id, label]) => <button type="button" key={id} role="radio" aria-checked={method === id} className="pt-chip" aria-pressed={method === id} onClick={() => setMethod(method === id ? "" : id)}>{label}</button>)}
        </div>
      </div>
      {method === "dinheiro" && <label className="pt-field"><span>Troco para (opcional)</span><input inputMode="decimal" placeholder="Ex.: 100,00" value={changeFor} onChange={ev => setChangeFor(ev.target.value)} /></label>}
      <label className="pt-field"><span>Observações (opcional)</span><input maxLength={200} placeholder="Ponto de referência, sem cebola…" value={notes} onChange={ev => setNotes(ev.target.value)} /></label>
      {error && <p className="pt-error" role="alert">{error}</p>}
      <button className="pt-btn pt-btn-block pt-btn-green" style={{ minHeight: 52 }} disabled={busy}><ShoppingBag size={18} /> {busy ? "Enviando…" : "Enviar pedido"}</button>
      {error && whatsapp && <a className="pt-btn pt-btn-light pt-btn-block" target="_blank" rel="noreferrer" href={whatsappUrl(whatsapp, message())}><MessageCircle size={17} /> Enviar pelo WhatsApp</a>}
      <p className="pt-small pt-muted" style={{ textAlign: "center" }}>O pedido vai direto para a loja, que confirma em seguida.</p>
    </form>
  </dialog>;
}
