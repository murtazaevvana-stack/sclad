'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { CarFront, Fuel, Gauge, Plus, Search, Trash2, Wrench, X } from 'lucide-react'

type FuelType = 'GASOLINE' | 'DIESEL' | 'HYBRID' | 'ELECTRIC' | 'OTHER'

type VehiclePart = {
  id: string
  stockCode: string
  descriptionRu: string
  descriptionEn: string | null
}

type Vehicle = {
  id: string
  model: string
  plateNumber: string | null
  vinOrChassis: string | null
  year: number | null
  fuelType: FuelType | null
  engine: string | null
  notes: string | null
  parts: VehiclePart[]
}

const fuelLabels: Record<FuelType, string> = {
  GASOLINE: 'Бензин',
  DIESEL: 'Дизель',
  HYBRID: 'Гибрид',
  ELECTRIC: 'Электро',
  OTHER: 'Другое',
}

async function readError(response: Response) {
  const payload = await response.json().catch(() => null) as { error?: string } | null
  return payload?.error ?? 'Произошла ошибка'
}

export function TransportCatalog() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [vehicleFormOpen, setVehicleFormOpen] = useState(false)
  const [partFormOpen, setPartFormOpen] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/vehicles')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        return response.json() as Promise<Vehicle[]>
      })
      .then((data) => { if (active) setVehicles(data) })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Не удалось загрузить транспорт') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const selected = vehicles.find((vehicle) => vehicle.id === selectedId) ?? null
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return vehicles
    return vehicles.filter((vehicle) => [
      vehicle.model,
      vehicle.plateNumber,
      vehicle.vinOrChassis,
      ...vehicle.parts.flatMap((part) => [part.stockCode, part.descriptionRu, part.descriptionEn]),
    ].some((value) => value?.toLowerCase().includes(needle)))
  }, [query, vehicles])

  async function createVehicle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const form = new FormData(event.currentTarget)
    const response = await fetch('/api/vehicles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    })
    if (!response.ok) {
      setError(await readError(response))
      setSaving(false)
      return
    }
    const vehicle = await response.json() as Vehicle
    setVehicles((current) => [vehicle, ...current])
    setVehicleFormOpen(false)
    setSelectedId(vehicle.id)
    setSaving(false)
  }

  async function createPart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    setError(null)
    const form = new FormData(event.currentTarget)
    const response = await fetch(`/api/vehicles/${selected.id}/parts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    })
    if (!response.ok) {
      setError(await readError(response))
      setSaving(false)
      return
    }
    const part = await response.json() as VehiclePart
    setVehicles((current) => current.map((vehicle) => vehicle.id === selected.id
      ? { ...vehicle, parts: [part, ...vehicle.parts] }
      : vehicle))
    setPartFormOpen(false)
    setSaving(false)
  }

  async function deletePart(partId: string) {
    if (!selected || !window.confirm('Удалить эту запчасть из карточки?')) return
    const response = await fetch(`/api/vehicles/${selected.id}/parts/${partId}`, { method: 'DELETE' })
    if (!response.ok) {
      setError(await readError(response))
      return
    }
    setVehicles((current) => current.map((vehicle) => vehicle.id === selected.id
      ? { ...vehicle, parts: vehicle.parts.filter((part) => part.id !== partId) }
      : vehicle))
  }

  async function deleteVehicle() {
    if (!selected || !window.confirm(`Удалить ${selected.model} и список его запчастей?`)) return
    const response = await fetch(`/api/vehicles/${selected.id}`, { method: 'DELETE' })
    if (!response.ok) {
      setError(await readError(response))
      return
    }
    setVehicles((current) => current.filter((vehicle) => vehicle.id !== selected.id))
    setSelectedId(null)
  }

  return (
    <>
      <div className="page-intro transport-intro">
        <div>
          <span className="eyebrow">КАТАЛОГ · K506</span>
          <h2>Транспорт и запчасти</h2>
          <p>Отдельная карточка для каждой машины. Без остатков и сроков годности.</p>
        </div>
        <button className="secondary add-button" onClick={() => { setError(null); setVehicleFormOpen(true) }}><Plus />Добавить машину</button>
      </div>

      <label className="search search-large transport-search">
        <Search />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Модель, госномер, VIN, Stock Code или название запчасти" />
      </label>

      {error && <p className="catalog-error" role="alert">{error}</p>}

      {loading ? <div className="catalog-empty">Загружаем транспорт…</div> : filtered.length === 0 ? (
        <div className="catalog-empty">
          <span><CarFront /></span>
          <h3>{vehicles.length === 0 ? 'Автомобилей пока нет' : 'Ничего не найдено'}</h3>
          <p>{vehicles.length === 0 ? 'Создайте первую карточку, например Toyota Hiace или Prado 150.' : 'Попробуйте изменить запрос.'}</p>
          {vehicles.length === 0 && <button className="primary" onClick={() => setVehicleFormOpen(true)}><Plus />Добавить машину</button>}
        </div>
      ) : (
        <div className="vehicle-grid">
          {filtered.map((vehicle) => (
            <button key={vehicle.id} className="vehicle-card" onClick={() => { setError(null); setSelectedId(vehicle.id) }}>
              <span className="vehicle-card-icon"><CarFront /></span>
              <span className="vehicle-card-copy">
                <small>{vehicle.plateNumber ?? 'БЕЗ ГОСНОМЕРА'}</small>
                <strong>{vehicle.model}</strong>
                <span>{[vehicle.year, vehicle.fuelType ? fuelLabels[vehicle.fuelType] : null, vehicle.engine].filter(Boolean).join(' · ') || 'Характеристики не указаны'}</span>
              </span>
              <span className="vehicle-part-count"><b>{vehicle.parts.length}</b><small>запчастей</small></span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="drawer-backdrop" onClick={() => { setSelectedId(null); setPartFormOpen(false) }}>
          <aside className="details vehicle-details" onClick={(event) => event.stopPropagation()}>
            <button className="icon-btn close" onClick={() => { setSelectedId(null); setPartFormOpen(false) }}><X /></button>
            <span className="eyebrow">КАРТОЧКА АВТОМОБИЛЯ</span>
            <h2>{selected.model}</h2>
            <p className="detail-code">{selected.plateNumber ?? 'Без госномера'}</p>

            <div className="vehicle-specs">
              <div><span>VIN / номер кузова</span><b>{selected.vinOrChassis ?? 'Не указан'}</b></div>
              <div><span>Год выпуска</span><b>{selected.year ?? 'Не указан'}</b></div>
              <div><span>Топливо</span><b>{selected.fuelType ? fuelLabels[selected.fuelType] : 'Не указано'}</b></div>
              <div><span>Двигатель</span><b>{selected.engine ?? 'Не указан'}</b></div>
            </div>
            {selected.notes && <p className="vehicle-notes">{selected.notes}</p>}

            <div className="parts-heading">
              <div><span className="eyebrow">ЗАПЧАСТИ</span><b>{selected.parts.length} позиций</b></div>
              <button className="edit-button" onClick={() => { setError(null); setPartFormOpen(true) }}><Plus />Добавить</button>
            </div>

            {selected.parts.length === 0 ? <div className="parts-empty"><Wrench /><span>Для этой машины запчасти ещё не добавлены</span></div> : (
              <div className="parts-list">
                {selected.parts.map((part) => (
                  <article key={part.id} className="part-row">
                    <div><code>{part.stockCode}</code><b>{part.descriptionRu}</b>{part.descriptionEn && <small>{part.descriptionEn}</small>}</div>
                    <button className="part-delete" onClick={() => deletePart(part.id)} aria-label="Удалить запчасть"><Trash2 /></button>
                  </article>
                ))}
              </div>
            )}

            <button className="delete-link" onClick={deleteVehicle}>Удалить карточку автомобиля</button>
          </aside>
        </div>
      )}

      {vehicleFormOpen && (
        <div className="modal-backdrop" onClick={() => setVehicleFormOpen(false)}>
          <form className="modal material-form vehicle-form" onSubmit={createVehicle} onClick={(event) => event.stopPropagation()}>
            <div className="modal-head"><div><span className="eyebrow">НОВЫЙ ТРАНСПОРТ</span><h2>Добавить машину</h2><p>Обязательна только модель. Остальное можно заполнить, если известно.</p></div><button type="button" className="icon-btn" onClick={() => setVehicleFormOpen(false)}><X /></button></div>
            <label>Модель автомобиля<input name="model" required placeholder="Toyota Hiace" autoFocus /></label>
            <div className="form-row"><label>Госномер<input name="plateNumber" placeholder="123 ABC 07" /></label><label>VIN / номер кузова<input name="vinOrChassis" placeholder="JT1234567890" /></label></div>
            <div className="form-row three"><label>Год выпуска<input name="year" type="number" min="1900" max={new Date().getFullYear() + 1} placeholder="2018" /></label><label>Топливо<select name="fuelType" defaultValue=""><option value="">Не указано</option><option value="GASOLINE">Бензин</option><option value="DIESEL">Дизель</option><option value="HYBRID">Гибрид</option><option value="ELECTRIC">Электро</option><option value="OTHER">Другое</option></select></label><label>Двигатель<input name="engine" placeholder="2.8 D / 1GD-FTV" /></label></div>
            <label>Заметка<input name="notes" placeholder="Необязательно" /></label>
            {error && <p className="catalog-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="secondary" onClick={() => setVehicleFormOpen(false)}>Отмена</button><button type="submit" className="primary" disabled={saving}>{saving ? 'Сохраняем…' : 'Создать карточку'}</button></div>
          </form>
        </div>
      )}

      {partFormOpen && selected && (
        <div className="modal-backdrop" onClick={() => setPartFormOpen(false)}>
          <form className="modal material-form part-form" onSubmit={createPart} onClick={(event) => event.stopPropagation()}>
            <div className="modal-head"><div><span className="eyebrow">{selected.model}</span><h2>Добавить запчасть</h2><p>Количество и сроки здесь не учитываются — это постоянный каталог.</p></div><button type="button" className="icon-btn" onClick={() => setPartFormOpen(false)}><X /></button></div>
            <label>Stock Code<input name="stockCode" required placeholder="901238" autoFocus /></label>
            <label>Описание на русском<input name="descriptionRu" required placeholder="Лампа головного света" /></label>
            <label>Description in English<input name="descriptionEn" placeholder="Headlight bulb" /></label>
            {error && <p className="catalog-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="secondary" onClick={() => setPartFormOpen(false)}>Отмена</button><button type="submit" className="primary" disabled={saving}>{saving ? 'Сохраняем…' : 'Добавить запчасть'}</button></div>
          </form>
        </div>
      )}
    </>
  )
}
