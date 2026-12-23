"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Package, RefreshCw } from "lucide-react";

type DashboardData = {
  batches: { id: string; batch: string; warehouseCode: string; stockCode: string; description: string; quantity: number; unit: string; expiryDate: string }[];
  criticalMaterials: { warehouseCode: string; stockCode: string; description: string; unit: string; minimum: number | null; quantity: number }[];
  tasks: { id: string; title: string; status: string; priority: string; dueAt: string | null }[];
  supplies: { id: string; name: string; quantity: number; unit: string; minQuantity: number | null }[];
};

function dayDiff(value: string) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / 86400000);
}

export function OperationsOverview() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/dashboard").then(async (response) => {
      if (!response.ok) throw new Error("Не удалось загрузить обзор");
      return response.json() as Promise<DashboardData>;
    }).then((result) => { if (active) setData(result); }).catch(() => { if (active) setError("Не удалось загрузить обзор"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey]);

  const expiring = useMemo(() => data?.batches.filter((batch) => dayDiff(batch.expiryDate) <= 60).sort((a, b) => dayDiff(a.expiryDate) - dayDiff(b.expiryDate)) ?? [], [data]);
  const critical = data?.criticalMaterials.filter((item) => item.minimum !== null && item.quantity < item.minimum) ?? [];
  const overdue = data?.tasks.filter((task) => task.status !== "DONE" && task.dueAt && new Date(task.dueAt).getTime() < Date.now()) ?? [];
  const lowSupplies = data?.supplies.filter((item) => item.minQuantity !== null && item.quantity <= item.minQuantity) ?? [];

  return <section className="directory-workspace overview-workspace">
    <div className="page-intro"><div><span className="eyebrow">ОПЕРАЦИОННЫЙ КОНТРОЛЬ</span><h2>Обзор склада</h2><p>Сроки партий, критические материалы и просроченные задачи. Данные собраны одним кэшируемым запросом.</p></div><button className="secondary" onClick={() => { setError(null); setRefreshKey((key) => key + 1); }}><RefreshCw /> Обновить</button></div>
    {error && <p className="catalog-error">{error}</p>}
    {loading ? <div className="directory-empty">Загружаем сводку…</div> : data && <>
      <div className="overview-metrics"><article><CalendarClock /><span>До 60 дней</span><b>{expiring.length}</b></article><article><AlertTriangle /><span>Ниже критического минимума</span><b>{critical.length}</b></article><article><CheckCircle2 /><span>Просроченные задачи</span><b>{overdue.length}</b></article><article><Package /><span>Принадлежности к заказу</span><b>{lowSupplies.length}</b></article></div>
      <div className="overview-grid"><section className="data-panel"><div className="panel-head">Партии с близким сроком</div>{expiring.length ? <div className="overview-list">{expiring.map((batch) => <article key={batch.id}><div><b>{batch.description}</b><small>{batch.warehouseCode} · {batch.stockCode} · Batch {batch.batch}</small></div><strong className={dayDiff(batch.expiryDate) <= 30 ? "supply-low" : ""}>{dayDiff(batch.expiryDate) < 0 ? `Просрочено на ${Math.abs(dayDiff(batch.expiryDate))} дн.` : `${dayDiff(batch.expiryDate)} дн.`}</strong></article>)}</div> : <p className="overview-empty">Ближайших сроков нет</p>}</section>
      <section className="data-panel"><div className="panel-head">Критические материалы</div>{critical.length ? <div className="overview-list">{critical.map((item) => <article key={`${item.warehouseCode}:${item.stockCode}`}><div><b>{item.description}</b><small>{item.warehouseCode} · {item.stockCode} · минимум {item.minimum} {item.unit}</small></div><strong className="supply-low">{item.quantity} {item.unit}</strong></article>)}</div> : <p className="overview-empty">Нет материалов ниже минимума</p>}</section>
      <section className="data-panel"><div className="panel-head">Просроченные задачи</div>{overdue.length ? <div className="overview-list">{overdue.map((task) => <article key={task.id}><b>{task.title}</b><strong className="supply-low">Просрочена</strong></article>)}</div> : <p className="overview-empty">Просроченных задач нет</p>}</section>
      <section className="data-panel"><div className="panel-head">Принадлежности ниже минимума</div>{lowSupplies.length ? <div className="overview-list">{lowSupplies.map((item) => <article key={item.id}><b>{item.name}</b><strong className="supply-low">{item.quantity} {item.unit}</strong></article>)}</div> : <p className="overview-empty">Позиции выше заданных минимумов</p>}</section></div>
    </>}
  </section>;
}
