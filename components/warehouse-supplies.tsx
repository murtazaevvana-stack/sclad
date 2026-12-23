"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Package, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import type { Unit } from "@/lib/generated/prisma/enums";

type Supply = { id: string; code: string | null; name: string; category: string | null; quantity: number; unit: Unit; minQuantity: number | null; maxQuantity: number | null; location: string | null; note: string | null; updatedAt: string };
const empty = { code: "", name: "", category: "", quantity: "", unit: "EA", minQuantity: "", maxQuantity: "", location: "", note: "" };

async function errorMessage(response: Response) {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error ?? "Не удалось выполнить запрос";
}

export function WarehouseSupplies() {
  const [items, setItems] = useState<Supply[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Supply | null>(null);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/warehouse-supplies").then(async (response) => {
      if (!response.ok) throw new Error(await errorMessage(response));
      return response.json() as Promise<Supply[]>;
    }).then((data) => { if (active) setItems(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить позиции"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const rows = useMemo(() => items.filter((item) => `${item.code ?? ""} ${item.name} ${item.category ?? ""} ${item.location ?? ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [items, query]);
  const lowCount = items.filter((item) => item.minQuantity !== null && item.quantity <= item.minQuantity).length;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(null);
    const form = new FormData(event.currentTarget);
    const response = await fetch(editing ? `/api/warehouse-supplies/${editing.id}` : "/api/warehouse-supplies", { method: editing ? "PATCH" : "POST", body: form });
    if (!response.ok) { setError(await errorMessage(response)); setSaving(false); return; }
    const saved = await response.json() as Supply;
    setItems((current) => editing ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
    setEditing(null); setAdding(false); setSaving(false);
  }

  async function remove(item: Supply) {
    if (!window.confirm(`Удалить «${item.name}»?`)) return;
    const response = await fetch(`/api/warehouse-supplies/${item.id}`, { method: "DELETE" });
    if (!response.ok) { setError(await errorMessage(response)); return; }
    setItems((current) => current.filter((row) => row.id !== item.id));
  }

  const formItem = editing ?? null;
  return <section className="directory-workspace supply-workspace">
    <div className="page-intro"><div><span className="eyebrow">СКЛАД · ТЕКУЩИЕ ОСТАТКИ</span><h2>Принадлежности</h2><p>Плёнка, материальные книги и другие расходники с минимальным ориентиром для заказа.</p></div><button className="primary" onClick={() => { setEditing(null); setAdding(true); }}><Plus /> Добавить позицию</button></div>
    <div className="supply-toolbar"><label className="search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по коду, названию или категории" /></label><span className="supply-summary">{items.length} позиций · {lowCount} требуют пополнения</span></div>
    {error && <p className="catalog-error" role="alert">{error}</p>}
    <div className="data-panel"><div className="panel-head"><span><Package /> Реестр принадлежностей</span><small>Хранится текущий остаток и порог заказа</small></div>
      {loading ? <div className="directory-empty">Загружаем позиции…</div> : rows.length ? <div className="table-wrap"><table className="supply-table"><thead><tr><th>Позиция</th><th>Категория</th><th>Остаток</th><th>Минимум / максимум</th><th>Место</th><th /></tr></thead><tbody>{rows.map((item) => {
        const low = item.minQuantity !== null && item.quantity <= item.minQuantity;
        return <tr key={item.id}><td><b>{item.name}</b><small>{item.code || "Без кода"}{item.note ? ` · ${item.note}` : ""}</small></td><td>{item.category || "—"}</td><td><b className={low ? "supply-low" : ""}>{item.quantity} {item.unit}</b>{low && <small className="supply-low-label"><AlertTriangle /> Ниже минимума</small>}</td><td>{item.minQuantity ?? "—"} / {item.maxQuantity ?? "—"} {item.unit}</td><td>{item.location || "—"}</td><td><div className="directory-actions"><button aria-label="Изменить" onClick={() => setEditing(item)}><Pencil /></button><button aria-label="Удалить" onClick={() => remove(item)}><Trash2 /></button></div></td></tr>;
      })}</tbody></table></div> : <div className="directory-empty">{items.length ? "По запросу ничего не найдено" : "Список пока пуст"}</div>}
    </div>
    {(adding || editing) && <div className="modal-backdrop" onClick={() => { setAdding(false); setEditing(null); }}><form className="modal material-form supply-form" onSubmit={save} onClick={(event) => event.stopPropagation()}>
      <div className="modal-head"><div><span className="eyebrow">ТЕКУЩИЙ ОСТАТОК</span><h2>{formItem ? "Изменить позицию" : "Добавить позицию"}</h2></div><button type="button" className="icon-btn" onClick={() => { setAdding(false); setEditing(null); }}><X /></button></div>
      <div className="form-row"><label>Название<input name="name" required defaultValue={formItem?.name ?? empty.name} placeholder="Плёнка для палет" /></label><label>Код<input name="code" defaultValue={formItem?.code ?? empty.code} /></label></div>
      <div className="form-row"><label>Категория<input name="category" defaultValue={formItem?.category ?? empty.category} placeholder="Упаковка" /></label><label>Место<input name="location" defaultValue={formItem?.location ?? empty.location} /></label></div>
      <div className="form-row"><label>Остаток<input name="quantity" type="number" min="0" step="0.001" required defaultValue={formItem?.quantity ?? empty.quantity} /></label><label>Единица<select name="unit" defaultValue={formItem?.unit ?? empty.unit}><option value="EA">EA · шт.</option><option value="ROL">ROL · рулон</option><option value="KG">KG · кг</option><option value="M">M · метр</option></select></label></div>
      <div className="form-row"><label>Минимум<input name="minQuantity" type="number" min="0" step="0.001" defaultValue={formItem?.minQuantity ?? empty.minQuantity} /></label><label>Максимум<input name="maxQuantity" type="number" min="0" step="0.001" defaultValue={formItem?.maxQuantity ?? empty.maxQuantity} /></label></div>
      <label>Примечание<input name="note" defaultValue={formItem?.note ?? empty.note} /></label>
      {error && <p className="catalog-error">{error}</p>}<div className="modal-actions"><button type="button" className="secondary" onClick={() => { setAdding(false); setEditing(null); }}>Отмена</button><button className="primary" disabled={saving}>{saving ? "Сохраняем…" : "Сохранить"}</button></div>
    </form></div>}
  </section>;
}
