"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CircleAlert, Package, Plus, Search } from "lucide-react";
import { invalidateConsumerCatalogMemoryCache } from "@/components/consumer-catalog";

type WarehouseCode = "K301" | "K411" | "K315" | "K316" | "SELLENO";
type CriticalItem = {
  warehouseCode: WarehouseCode; warehouseName: string; tracksStock: boolean;
  materialId: string; stockCode: string; descriptionRu: string; descriptionEn: string | null;
  unit: string; category: string; minQuantity: number | null; actualQuantity: number | null;
  deficit: number | null; status: "UNTRACKED" | "ENOUGH" | "DEFICIT" | "ZERO";
};
type Option = { materialId: string; stockCode: string; descriptionRu: string; unit: string };
const warehouses: WarehouseCode[] = ["K301", "K411", "K315", "K316", "SELLENO"];

async function readError(response: Response) {
  const data = await response.json().catch(() => null) as { error?: string } | null;
  return data?.error ?? "Не удалось выполнить действие";
}

function statusLabel(item: CriticalItem) {
  if (item.status === "UNTRACKED") return "Остаток не учитывается";
  if (item.status === "ZERO") return "Нулевой остаток";
  if (item.status === "DEFICIT") return "Дефицит";
  return "Запас достаточный";
}

export function CriticalMaterials() {
  const [items, setItems] = useState<CriticalItem[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [warehouse, setWarehouse] = useState<WarehouseCode>("K301");
  const [materialId, setMaterialId] = useState("");
  const [minimum, setMinimum] = useState("");
  const [query, setQuery] = useState("");
  const [filterWarehouse, setFilterWarehouse] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ENOUGH" | "SHORTAGE" | "ZERO">("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minimumDrafts, setMinimumDrafts] = useState<Record<string, string>>({});

  async function loadItems() {
    const response = await fetch("/api/critical-materials", { cache: "no-store" });
    if (!response.ok) throw new Error(await readError(response));
    setItems(await response.json() as CriticalItem[]);
  }

  useEffect(() => {
    let active = true;
    loadItems().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить позиции"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const endpoint = warehouse === "K301" || warehouse === "K411"
      ? `/api/inventory?warehouse=${warehouse}`
      : `/api/consumer-materials?warehouse=${warehouse}`;
    fetch(endpoint).then(async (response) => {
      if (!response.ok) throw new Error(await readError(response));
      return response.json() as Promise<Record<string, unknown>[]>;
    }).then((rows) => {
      const seen = new Set<string>();
      const next = rows.flatMap((row) => {
        const id = String(row.materialId ?? row.id ?? "");
        if (!id || seen.has(id)) return [];
        seen.add(id);
        return [{ materialId: id, stockCode: String(row.code ?? row.stockCode ?? ""), descriptionRu: String(row.name ?? row.descriptionRu ?? ""), unit: String(row.unit ?? "") }];
      });
      if (active) { setOptions(next); setMaterialId(""); }
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить каталог склада"); });
    return () => { active = false; };
  }, [warehouse]);

  const filtered = useMemo(() => items.filter((item) => {
    const matchesWarehouse = filterWarehouse === "ALL" || item.warehouseCode === filterWarehouse;
    const matchesStatus = statusFilter === "ALL" || (statusFilter === "ENOUGH" ? item.status === "ENOUGH" : statusFilter === "ZERO" ? item.status === "ZERO" : item.status === "DEFICIT" || item.status === "ZERO");
    const needle = query.trim().toLocaleLowerCase("ru");
    const matchesQuery = !needle || `${item.warehouseCode} ${item.stockCode} ${item.descriptionRu} ${item.descriptionEn ?? ""} ${item.category}`.toLocaleLowerCase("ru").includes(needle);
    return matchesWarehouse && matchesQuery && matchesStatus;
  }), [filterWarehouse, items, query, statusFilter]);

  async function addCritical(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!materialId || !minimum.trim()) return;
    setSaving(true); setError(null);
    const response = await fetch("/api/critical-materials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ warehouseCode: warehouse, materialId, minQuantity: minimum }) });
    if (!response.ok) { setError(await readError(response)); setSaving(false); return; }
    setMinimum(""); setMaterialId("");
    await loadItems();
    invalidateConsumerCatalogMemoryCache();
    window.dispatchEvent(new Event("sclad:critical-updated"));
    setSaving(false);
  }

  async function updateMinimum(item: CriticalItem) {
    const raw = minimumDrafts[`${item.warehouseCode}:${item.materialId}`] ?? String(item.minQuantity ?? "");
    const response = await fetch(`/api/critical-materials/${item.warehouseCode}/${item.materialId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isCritical: true, minQuantity: raw }) });
    if (!response.ok) { setError(await readError(response)); return; }
    await loadItems();
    invalidateConsumerCatalogMemoryCache();
    window.dispatchEvent(new Event("sclad:critical-updated"));
  }

  async function removeCritical(item: CriticalItem) {
    if (!window.confirm(`Снять критическую отметку с ${item.stockCode} для ${item.warehouseCode}?`)) return;
    const response = await fetch(`/api/critical-materials/${item.warehouseCode}/${item.materialId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isCritical: false, minQuantity: item.minQuantity ?? 0 }) });
    if (!response.ok) { setError(await readError(response)); return; }
    await loadItems();
    invalidateConsumerCatalogMemoryCache();
    window.dispatchEvent(new Event("sclad:critical-updated"));
  }

  const counts = {
    total: items.length,
    shortage: items.filter((item) => item.status === "DEFICIT" || item.status === "ZERO").length,
    zero: items.filter((item) => item.status === "ZERO").length,
    untracked: items.filter((item) => item.status === "UNTRACKED").length,
  };

  return <section className="critical-workspace">
    <div className="page-intro"><div><span className="eyebrow">КОНТРОЛЬ ЗАПАСА · ВСЕ СКЛАДЫ</span><h2>Критические материалы</h2><p>Отмечайте позиции вручную и задавайте минимум для каждого склада отдельно.</p></div></div>
    <div className="critical-metrics"><button type="button" className={statusFilter === "ALL" ? "selected" : ""} onClick={() => setStatusFilter("ALL")}><small>Критических позиций</small><b>{counts.total}</b></button><button type="button" className={`shortage ${statusFilter === "SHORTAGE" ? "selected" : ""}`} onClick={() => setStatusFilter("SHORTAGE")}><small>Ниже минимума</small><b>{counts.shortage}</b></button><button type="button" className={`zero ${statusFilter === "ZERO" ? "selected" : ""}`} onClick={() => setStatusFilter("ZERO")}><small>Нулевой остаток</small><b>{counts.zero}</b></button><button type="button" className={statusFilter === "ENOUGH" ? "selected" : ""} onClick={() => setStatusFilter("ENOUGH")}><small>Запас достаточный</small><b>{items.filter((item) => item.status === "ENOUGH").length}</b></button></div>
    <form className="critical-add-form" onSubmit={addCritical}>
      <div><span className="eyebrow">ДОБАВИТЬ ПОЗИЦИЮ</span><b>Складской минимум</b><small>Критичность задаётся отдельно для каждого склада.</small></div>
      <label><span>Склад</span><select value={warehouse} onChange={(event) => setWarehouse(event.target.value as WarehouseCode)}>{warehouses.map((code) => <option key={code} value={code}>{code === "SELLENO" ? "Силлено" : code}</option>)}</select></label>
      <label className="critical-material-select"><span>Материал</span><select value={materialId} onChange={(event) => setMaterialId(event.target.value)} required><option value="">Выберите материал</option>{options.map((option) => <option key={option.materialId} value={option.materialId}>{option.stockCode} · {option.descriptionRu}</option>)}</select></label>
      <label><span>Минимальный запас</span><div className="critical-min-input"><input type="number" min="0" step="0.001" value={minimum} onChange={(event) => setMinimum(event.target.value)} required placeholder="0" /><span>{options.find((item) => item.materialId === materialId)?.unit ?? "ед."}</span></div></label>
      <button className="primary" type="submit" disabled={saving || !options.length}><Plus /> {saving ? "Сохраняю…" : "Добавить"}</button>
    </form>
    {error && <p className="catalog-error" role="alert">{error}</p>}
    <div className="critical-toolbar"><label className="search search-large"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по складу, Stock Code или описанию" /></label><select value={filterWarehouse} onChange={(event) => setFilterWarehouse(event.target.value)}><option value="ALL">Все склады</option>{warehouses.map((code) => <option key={code}>{code}</option>)}</select></div>
    <div className="critical-table-panel"><div className="critical-table-heading"><span><Package /><b>Реестр критических позиций</b></span><small>{filtered.length} позиций</small></div>{loading ? <div className="task-empty">Загружаю данные…</div> : filtered.length ? <div className="critical-table-wrap"><table className="critical-table"><thead><tr><th>Склад</th><th>Stock Code / Материал</th><th>Фактический остаток</th><th>Минимум</th><th>Дефицит</th><th>Обеспеченность</th><th /></tr></thead><tbody>{filtered.map((item) => <tr key={`${item.warehouseCode}:${item.materialId}`} className={`critical-row-${item.status.toLowerCase()}`}><td><span className="critical-warehouse-tag">{item.warehouseCode}</span></td><td><b className="critical-code">{item.stockCode}</b><small>{item.descriptionRu}</small></td><td>{item.tracksStock ? <b>{item.actualQuantity} {item.unit}</b> : <span className="critical-untracked">Не учитывается</span>}</td><td><div className="critical-row-min"><input aria-label={`Минимум для ${item.stockCode}`} type="number" min="0" step="0.001" value={minimumDrafts[`${item.warehouseCode}:${item.materialId}`] ?? String(item.minQuantity ?? "")} onChange={(event) => setMinimumDrafts((current) => ({ ...current, [`${item.warehouseCode}:${item.materialId}`]: event.target.value }))} /><span>{item.unit}</span><button className="critical-save" title="Сохранить минимум" onClick={() => updateMinimum(item)}><Check /></button></div></td><td>{item.deficit === null ? "—" : <b className={item.deficit > 0 ? "critical-deficit" : ""}>{item.deficit} {item.unit}</b>}</td><td><span className={`critical-status ${item.status.toLowerCase()}`}>{statusLabel(item)}</span></td><td><button className="critical-remove" onClick={() => removeCritical(item)}>Снять отметку</button></td></tr>)}</tbody></table></div> : <div className="critical-empty"><span><AlertTriangle /></span><b>{items.length ? "Ничего не найдено" : "Критические материалы ещё не отмечены"}</b><small>{items.length ? "Измените поиск или склад." : "Выберите склад, материал и минимальный запас выше."}</small></div>}</div>
    <p className="critical-note"><CircleAlert /> K315, K316 и Силлено — каталоги без количественного учёта. Для них показываем минимум, но не считаем отсутствующий остаток дефицитом.</p>
  </section>;
}
