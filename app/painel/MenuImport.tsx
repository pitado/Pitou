"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Camera, Download, FileSpreadsheet, Sparkles, Trash2, Upload, X } from "lucide-react";
import { api } from "../components/client";

type Item = { name: string; description: string; category: string; price: number | null; photo_url: string };
type Row = Item & { key: number; on: boolean; priceText: string };
type Source = "foto" | "texto";
type Info = { ai: boolean; maxFiles: number; maxFileBytes: number };

const TEMPLATE = "nome;preço;categoria;descrição\nX-Burger;22,90;Lanches;Pão, carne 150g, queijo e molho da casa\nCoca-Cola lata;6,00;Bebidas;\n";
const priceText = (p: number | null) => p === null ? "" : p.toFixed(2).replace(".", ",");

/** Converte qualquer foto (inclusive HEIC do iPhone, quando o navegador abre) em JPEG de até 2000px. */
async function imageToJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error(`Não consegui abrir "${file.name}". Envie em JPG ou PNG.`);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error(`Não consegui ler "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export default function MenuImport({ onClose, onImported }: { onClose: () => void; onImported: (msg: string) => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [source, setSource] = useState<Source>("foto");
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [busy, setBusy] = useState<"" | "lendo" | "salvando">("");
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<Info>("/api/painel/menu/import").then(i => { setInfo(i); if (!i.ai) setSource("texto"); }).catch(err => setError(err.message));
  }, []);

  function addFiles(list: FileList | File[]) {
    setError("");
    const picked = Array.from(list);
    const sheet = picked.find(f => /\.(csv|tsv|txt)$/i.test(f.name) || f.type === "text/csv" || f.type === "text/plain");
    if (sheet) { // planilha ou texto: lê no navegador e vai para a aba de texto
      sheet.text().then(t => { setText(t); setSource("texto"); }).catch(() => setError("Não consegui ler esse arquivo."));
      return;
    }
    if (picked.some(f => /\.(xlsx?|ods|numbers)$/i.test(f.name))) {
      setError("Planilha do Excel: use Arquivo > Salvar como > CSV, ou selecione as células, copie e cole na aba Planilha ou texto.");
      return;
    }
    const ok = picked.filter(f => f.type.startsWith("image/") || f.type === "application/pdf");
    if (ok.length < picked.length) setError("Alguns arquivos foram ignorados. Envie fotos ou PDF.");
    const max = info?.maxFiles || 6;
    const next = [...files, ...ok].slice(0, max);
    if (files.length + ok.length > max) setError(`Até ${max} arquivos por vez. Importe o resto depois.`);
    setFiles(next);
  }

  async function read(useAi: boolean) {
    setBusy("lendo"); setError("");
    try {
      const body: Record<string, unknown> = {};
      if (source === "foto") {
        if (!files.length) throw new Error("Escolha as fotos ou o PDF do cardápio.");
        const limit = info?.maxFileBytes || 8 * 1024 * 1024;
        body.files = await Promise.all(files.map(async f => {
          if (f.type === "application/pdf") {
            if (f.size > limit) throw new Error(`"${f.name}" passa de 8 MB. Envie um PDF menor ou fotos das páginas.`);
            return { media_type: "application/pdf", data: await fileToBase64(f) };
          }
          return { media_type: "image/jpeg", data: await imageToJpeg(f) };
        }));
      } else {
        if (!text.trim()) throw new Error("Cole o cardápio ou a planilha.");
        body.text = text;
        body.ai = useAi;
      }
      const r = await api<{ items: Item[] }>("/api/painel/menu/import", { method: "POST", body });
      setRows(r.items.map((it, key) => ({ ...it, key, on: true, priceText: priceText(it.price) })));
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(""); }
  }

  const chosen = rows?.filter(r => r.on) || [];
  const noPrice = chosen.filter(r => !/^\s*(r\$\s*)?\d[\d.]*(,\d{1,2})?\s*$/i.test(r.priceText));

  async function save() {
    if (!rows) return;
    setError("");
    if (!chosen.length) return setError("Marque pelo menos um produto.");
    if (noPrice.length) return setError(`Falta o preço de ${noPrice.length === 1 ? `"${noPrice[0].name}"` : `${noPrice.length} produtos`}. Preencha ou desmarque.`);
    setBusy("salvando");
    try {
      const r = await api<{ inserted: number; updated: number; skipped: number }>("/api/painel/menu/import", {
        method: "PUT",
        body: { update_existing: updateExisting, items: chosen.map(({ name, description, category, priceText: p, photo_url }) => ({ name, description, category, price: p.replace(/r\$|\s/gi, ""), photo_url })) },
      });
      const parts = [`${r.inserted} ${r.inserted === 1 ? "produto novo" : "produtos novos"}`];
      if (r.updated) parts.push(`${r.updated} atualizado${r.updated === 1 ? "" : "s"}`);
      if (r.skipped) parts.push(`${r.skipped} já existia${r.skipped === 1 ? "" : "m"} e ficou como estava`);
      onImported(`Cardápio importado: ${parts.join(", ")}.`);
    } catch (err) { setError((err as Error).message); setBusy(""); }
  }

  const edit = (key: number, patch: Partial<Row>) => setRows(rs => rs!.map(r => r.key === key ? { ...r, ...patch } : r));

  if (rows) return <div className="pt-import pt-stack">
    <div className="pt-between">
      <div>
        <h3>Confira antes de salvar</h3>
        <p className="pt-muted pt-small" style={{ marginTop: 4 }}>Encontrei {rows.length} {rows.length === 1 ? "produto" : "produtos"}. Corrija o que precisar e desmarque o que não quer importar. Nada foi salvo ainda.</p>
      </div>
      <button className="pt-icon-btn" aria-label="Fechar importação" onClick={onClose}><X size={18} /></button>
    </div>
    <div className="pt-table-wrap"><table className="pt-table pt-table-cards pt-import-table">
      <thead><tr><th><input type="checkbox" aria-label="Marcar todos" checked={chosen.length === rows.length} onChange={ev => setRows(rows.map(r => ({ ...r, on: ev.target.checked })))} /></th><th>Nome</th><th>Preço (R$)</th><th>Categoria</th><th>Descrição</th><th></th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.key} data-off={r.on ? undefined : ""}>
        <td data-label="Importar"><input type="checkbox" checked={r.on} onChange={ev => edit(r.key, { on: ev.target.checked })} aria-label={`Importar ${r.name}`} /></td>
        <td data-label="Nome" className="wrap"><input className="pt-input" value={r.name} maxLength={90} onChange={ev => edit(r.key, { name: ev.target.value })} /></td>
        <td data-label="Preço (R$)"><input className="pt-input" inputMode="decimal" value={r.priceText} placeholder="0,00" aria-invalid={r.on && noPrice.includes(r) ? true : undefined} onChange={ev => edit(r.key, { priceText: ev.target.value })} /></td>
        <td data-label="Categoria"><input className="pt-input" value={r.category} maxLength={60} list="pt-import-cats" onChange={ev => edit(r.key, { category: ev.target.value })} /></td>
        <td data-label="Descrição" className="wrap"><input className="pt-input" value={r.description} maxLength={400} onChange={ev => edit(r.key, { description: ev.target.value })} /></td>
        <td data-label=""><button className="pt-icon-btn" aria-label={`Remover ${r.name}`} onClick={() => setRows(rows.filter(x => x.key !== r.key))}><Trash2 size={16} /></button></td>
      </tr>)}</tbody>
    </table></div>
    <datalist id="pt-import-cats">{Array.from(new Set(rows.map(r => r.category).filter(Boolean))).map(c => <option key={c} value={c} />)}</datalist>
    <label className="pt-check"><input type="checkbox" checked={updateExisting} onChange={ev => setUpdateExisting(ev.target.checked)} /> Se o produto já estiver no cardápio (mesmo nome e categoria), atualizar preço e descrição</label>
    {error && <p className="pt-error" role="alert">{error}</p>}
    <div className="pt-row">
      <button className="pt-btn" disabled={!!busy || !chosen.length} onClick={save}>{busy === "salvando" ? "Salvando…" : `Importar ${chosen.length} ${chosen.length === 1 ? "produto" : "produtos"}`}</button>
      <button className="pt-btn pt-btn-light" disabled={!!busy} onClick={() => setRows(null)}>Voltar</button>
    </div>
  </div>;

  return <div className="pt-import pt-stack">
    <div className="pt-between">
      <div>
        <h3>Importar cardápio</h3>
        <p className="pt-muted pt-small" style={{ marginTop: 4 }}>Traga o cardápio que você já tem no iFood, Anota AI, Goomer, WhatsApp ou no papel. Você confere tudo antes de salvar.</p>
      </div>
      <button className="pt-icon-btn" aria-label="Fechar importação" onClick={onClose}><X size={18} /></button>
    </div>
    <div className="pt-seg" role="group" aria-label="Como importar">
      <button aria-pressed={source === "foto"} onClick={() => setSource("foto")}>Foto, print ou PDF</button>
      <button aria-pressed={source === "texto"} onClick={() => setSource("texto")}>Planilha ou texto</button>
    </div>

    {source === "foto" ? <>
      {info && !info.ai && <p className="pt-notice">A leitura por foto ainda não está ligada neste Pitou. Por enquanto, use <b>Planilha ou texto</b>.</p>}
      <div className="pt-logo-drop" data-over={over ? "" : undefined}
        onDragOver={(ev: DragEvent) => { ev.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(ev: DragEvent) => { ev.preventDefault(); setOver(false); addFiles(ev.dataTransfer.files); }}>
        <Camera size={28} aria-hidden />
        <div className="pt-grow">
          <b>Fotos do cardápio, prints da tela do app ou o PDF</b>
          <p className="pt-small pt-muted">No iFood ou outro app, abra a sua loja e tire prints da tela rolando o cardápio. Até {info?.maxFiles || 6} arquivos por vez.</p>
        </div>
        <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => fileInput.current?.click()}><Upload size={16} /> Escolher</button>
        <input ref={fileInput} type="file" hidden multiple accept="image/*,application/pdf,.csv,.txt" onChange={ev => { if (ev.target.files) addFiles(ev.target.files); ev.target.value = ""; }} />
      </div>
      {files.length > 0 && <div className="pt-choices">{files.map((f, i) => <span key={i} className="pt-choice">{f.name.length > 28 ? f.name.slice(0, 25) + "…" : f.name}
        <button className="pt-icon-btn" style={{ width: 28, height: 28 }} aria-label={`Tirar ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={14} /></button></span>)}</div>}
      {error && <p className="pt-error" role="alert">{error}</p>}
      <div className="pt-row">
        <button className="pt-btn" disabled={!!busy || !files.length || !info?.ai} onClick={() => read(true)}><Sparkles size={17} /> {busy === "lendo" ? "Lendo o cardápio… pode levar 1 minuto" : "Ler cardápio"}</button>
      </div>
    </> : <>
      <label className="pt-field"><span>Cole aqui a planilha ou o texto do cardápio</span>
        <textarea rows={9} value={text} onChange={ev => setText(ev.target.value)} placeholder={"Copie as células da planilha (com o cabeçalho nome e preço) ou cole o texto, um produto por linha:\n\nLanches\nX-Burger ........ R$ 22,90\nPão, carne 150g, queijo e molho da casa\nX-Salada  24,50"} />
      </label>
      <div className="pt-row">
        <button className="pt-btn pt-btn-light pt-btn-sm" onClick={() => fileInput.current?.click()}><FileSpreadsheet size={16} /> Abrir arquivo CSV</button>
        <a className="pt-btn pt-btn-light pt-btn-sm" download="modelo-cardapio-pitou.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + TEMPLATE)}`}><Download size={16} /> Baixar modelo de planilha</a>
        <input ref={fileInput} type="file" hidden accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={ev => { if (ev.target.files) addFiles(ev.target.files); ev.target.value = ""; }} />
      </div>
      {error && <p className="pt-error" role="alert">{error}</p>}
      <div className="pt-row">
        <button className="pt-btn" disabled={!!busy || !text.trim()} onClick={() => read(false)}>{busy === "lendo" ? "Lendo…" : "Ler produtos"}</button>
        {info?.ai && <button className="pt-btn pt-btn-light" disabled={!!busy || !text.trim()} onClick={() => read(true)}><Sparkles size={17} /> Ler com IA</button>}
      </div>
    </>}
  </div>;
}
