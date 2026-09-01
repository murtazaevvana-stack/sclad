'use client'

import { useMemo, useState } from 'react'
import { Bell, Boxes, ChevronDown, CircleHelp, Clock3, Filter, LogOut, Menu, Moon, Package, Pencil, Plus, Search, Settings, Sun, Truck, X } from 'lucide-react'
import { logoutAction } from './login/actions'

type Section = 'K301' | 'K411' | 'K506'
type Material = { code: string; name: string; category: string; location: string; qty: number; unit: 'KG' | 'ROL' | 'EA'; expiry: string; batch: string }
type Transport = { vehicle: string; plate: string; type: string; stockCode: string; material: string; quantity: number; location: string; updated: string }
const initialMaterials: Record<'K301' | 'K411', Material[]> = {
  K301: [
    { code: 'MAT-00841', name: 'Гидравлическая жидкость HLP 46', category: 'Смазочные материалы', location: 'A-04 / Ячейка 12', qty: 186, unit: 'KG', expiry: '2027-02-14', batch: 'HL46-2402' },
    { code: 'MAT-00612', name: 'Промышленный клей 2216', category: 'Расходные материалы', location: 'B-02 / Ячейка 03', qty: 24, unit: 'EA', expiry: '2026-09-03', batch: 'AD-99102' },
    { code: 'MAT-00498', name: 'Нитриловые перчатки, XL', category: 'Безопасность', location: 'C-01 / Ячейка 08', qty: 420, unit: 'EA', expiry: '2028-06-19', batch: 'NG-8824' },
    { code: 'MAT-00217', name: 'Фильтрующий элемент 10 мкм', category: 'Запасные части', location: 'A-01 / Ячейка 18', qty: 38, unit: 'EA', expiry: '2026-08-29', batch: 'FE-1920' },
    { code: 'MAT-00108', name: 'Абсорбирующие салфетки', category: 'Безопасность', location: 'C-03 / Ячейка 02', qty: 96, unit: 'ROL', expiry: '2026-08-26', batch: 'AP-4421' },
  ],
  K411: [
    { code: 'CHEM-0148', name: 'Ингибитор коррозии CI-7', category: 'Химия', location: 'C-04 / Шкаф 02', qty: 40, unit: 'KG', expiry: '2026-09-18', batch: 'CI7-1182' },
    { code: 'CHEM-0148', name: 'Ингибитор коррозии CI-7', category: 'Химия', location: 'C-04 / Шкаф 02', qty: 20, unit: 'KG', expiry: '2027-03-12', batch: 'CI7-1264' },
    { code: 'CHEM-0031', name: 'Очиститель-растворитель SC-90', category: 'Химия', location: 'C-02 / Шкаф 04', qty: 7, unit: 'EA', expiry: '2026-08-31', batch: 'SC90-4008' },
    { code: 'MAT-1102', name: 'Защитные комбинезоны', category: 'СИЗ', location: 'B-01 / Стеллаж 06', qty: 86, unit: 'EA', expiry: '2029-01-12', batch: 'PC-6621' },
    { code: 'CHEM-0088', name: 'Эпоксидная смола, основа', category: 'Химия', location: 'C-05 / Шкаф 01', qty: 3, unit: 'EA', expiry: '2026-08-27', batch: 'ER-7820' },
  ],
}
const transport: Transport[] = [
  { vehicle: 'Погрузчик Toyota 8FG25', plate: 'FL-024', type: 'Погрузчик', stockCode: 'SP-8821', material: 'Гидравлический фильтр', quantity: 4, location: 'K506 / Стеллаж 03', updated: 'Сегодня, 08:42' },
  { vehicle: 'Грузовик Volvo FMX', plate: 'TR-117', type: 'Грузовик', stockCode: 'SP-4208', material: 'Комплект тормозных колодок', quantity: 2, location: 'K506 / Стеллаж 01', updated: 'Вчера, 16:20' },
  { vehicle: 'Кран Liebherr LTM', plate: 'CR-008', type: 'Кран', stockCode: 'SP-1094', material: 'Моторное масло 15W-40', quantity: 18, location: 'K506 / Сектор 02', updated: '24 авг., 14:05' },
  { vehicle: 'Фургон Ford Transit', plate: 'VN-031', type: 'Фургон', stockCode: 'SP-7712', material: 'Рабочая LED-лампа', quantity: 6, location: 'K506 / Стеллаж 05', updated: '22 авг., 11:15' },
]
function daysLeft(date: string) { const today = new Date(); today.setHours(0, 0, 0, 0); return Math.ceil((new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86400000) }
function status(days: number): [string, string] { return days > 90 ? ['Срок в норме', 'success'] : days > 30 ? ['До 60 дней', 'warning'] : days > 20 ? ['До 30 дней', 'danger'] : days >= 0 ? ['До 20 дней', 'danger'] : ['Просрочено', 'critical'] }

export default function Home() {
  const [inventory, setInventory] = useState(initialMaterials)
  const [section, setSection] = useState<Section>('K301')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Все статусы')
  const [dark, setDark] = useState(true)
  const [mobile, setMobile] = useState(false)
  const [selected, setSelected] = useState<Material | Transport | null>(null)
  const [editing, setEditing] = useState(false)
  const [add, setAdd] = useState(false)
  const isTransport = section === 'K506'
  const rows = useMemo(() => isTransport ? transport.filter((x) => `${x.vehicle} ${x.plate} ${x.stockCode} ${x.material}`.toLowerCase().includes(query.toLowerCase())) : inventory[section].filter((x) => `${x.code} ${x.name} ${x.location} ${x.batch}`.toLowerCase().includes(query.toLowerCase())).filter((x) => filter === 'Все статусы' || status(daysLeft(x.expiry))[0] === filter), [section, query, filter, isTransport, inventory])
  const heading = isTransport ? 'Транспорт' : section === 'K301' ? 'Материалы' : 'Материалы и химия'
  function addMaterial(formData: FormData) {
    if (section === 'K506') return
    const material: Material = {
      code: String(formData.get('code')).trim().toUpperCase(),
      name: String(formData.get('name')).trim(),
      category: String(formData.get('category')).trim(),
      location: String(formData.get('location')).trim(),
      qty: Number(formData.get('qty')),
      unit: String(formData.get('unit')) as Material['unit'],
      expiry: String(formData.get('expiry')),
      batch: String(formData.get('batch')).trim().toUpperCase(),
    }
    setInventory((current) => ({ ...current, [section]: [material, ...current[section]] }))
    setAdd(false)
  }
  function deleteMaterial(material: Material) {
    if (section === 'K506') return
    setInventory((current) => ({ ...current, [section]: current[section].filter((item) => !(item.code === material.code && item.batch === material.batch && item.expiry === material.expiry)) }))
    setSelected(null)
  }
  function updateMaterial(formData: FormData) {
    if (section === 'K506' || !selected || !('batch' in selected)) return
    const previous = selected
    const updated: Material = {
      code: String(formData.get('code')).trim().toUpperCase(),
      name: String(formData.get('name')).trim(),
      category: String(formData.get('category')).trim(),
      location: String(formData.get('location')).trim(),
      qty: Number(formData.get('qty')),
      unit: String(formData.get('unit')) as Material['unit'],
      expiry: String(formData.get('expiry')),
      batch: String(formData.get('batch')).trim().toUpperCase(),
    }
    setInventory((current) => ({ ...current, [section]: current[section].map((item) => item.code === previous.code && item.batch === previous.batch && item.expiry === previous.expiry ? updated : item) }))
    setSelected(updated)
    setEditing(false)
  }
  function closeDetails() {
    setSelected(null)
    setEditing(false)
  }
  return <div className={dark ? 'dark' : ''}><div className="app-shell">
    <aside className={`sidebar ${mobile ? 'open' : ''}`}><div className="brand"><span className="brand-mark"><Boxes /></span><span className="brand-copy"><b>Warehouse</b><small>Inventory Control</small></span><button className="icon-btn mobile-close" onClick={() => setMobile(false)}><X /></button></div><nav><p className="nav-label">СКЛАДЫ</p>{(['K301', 'K411', 'K506'] as Section[]).map((x) => <button className={`nav-item ${section === x ? 'active' : ''}`} key={x} onClick={() => { setSection(x); setFilter('Все статусы'); setMobile(false) }}>{x === 'K506' ? <Truck /> : <Package />}<span>{x}</span><small>{x === 'K506' ? 'Транспорт' : x === 'K301' ? 'Материалы' : 'Химия'}</small></button>)}<p className="nav-label">СИСТЕМА</p><button className="nav-item"><Settings /><span>Настройки</span></button></nav><div className="sidebar-foot"><i />Система работает</div></aside>
    <main className="main"><header><button className="icon-btn mobile-menu" onClick={() => setMobile(true)}><Menu /></button><div className="breadcrumb"><span className="eyebrow">ОПЕРАЦИОННЫЙ ЦЕНТР</span><h1><b>{section}</b><span>/</span>{heading}</h1></div><div className="header-actions"><span className="sync-status"><i /> Данные актуальны</span><button className="icon-btn" aria-label="Переключить тему" onClick={() => setDark(!dark)}>{dark ? <Sun /> : <Moon />}</button><button className="icon-btn notification" aria-label="Уведомления"><Bell /><i /></button><button className="icon-btn" aria-label="Помощь"><CircleHelp /></button><span className="avatar">АК</span><form action={logoutAction}><button className="icon-btn logout-button" aria-label="Выйти из кабинета" title="Выйти"><LogOut /></button></form></div></header>
      <div className="content"><div className="page-intro"><div><span className="eyebrow">ОБЗОР · {section}</span><h2>{heading}</h2><p>{isTransport ? 'Транспорт, закреплённые материалы и места хранения' : 'Остатки, размещение и контроль сроков годности'}</p></div><button className="secondary add-button" onClick={() => setAdd(true)}><Plus />Добавить материал</button></div>
        <div className="search-row"><label className="search search-large"><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={isTransport ? 'Поиск по транспорту, Stock Code или материалу' : 'Поиск по названию, коду или месту хранения'} /></label>{!isTransport && <select value={filter} onChange={(e) => setFilter(e.target.value)}><option>Все статусы</option><option>Срок в норме</option><option>До 60 дней</option><option>До 30 дней</option><option>До 20 дней</option><option>Просрочено</option></select>}</div>
        {!isTransport && <div className="expiry-filters"><button className={filter === 'Все статусы' ? 'selected' : ''} onClick={() => setFilter('Все статусы')}><span>Всего партий</span><strong>{inventory[section].length}</strong></button><button className={filter === 'Срок в норме' ? 'selected' : ''} onClick={() => setFilter('Срок в норме')}><span>Срок в норме</span><strong className="green">{inventory[section].filter((x) => daysLeft(x.expiry) > 90).length}</strong></button><button className={filter === 'До 60 дней' ? 'selected' : ''} onClick={() => setFilter('До 60 дней')}><span>До 60 дней</span><strong className="yellow">{inventory[section].filter((x) => daysLeft(x.expiry) > 30 && daysLeft(x.expiry) <= 90).length}</strong></button><button className={filter === 'До 30 дней' ? 'selected' : ''} onClick={() => setFilter('До 30 дней')}><span>До 30 дней</span><strong className="orange">{inventory[section].filter((x) => daysLeft(x.expiry) >= 0 && daysLeft(x.expiry) <= 30).length}</strong></button><button className={filter === 'Просрочено' ? 'selected' : ''} onClick={() => setFilter('Просрочено')}><span>Просрочено</span><strong className="red">{inventory[section].filter((x) => daysLeft(x.expiry) < 0).length}</strong></button></div>}
        {!isTransport && <div className="attention"><div><Clock3 /><span><b>Требует внимания</b><small>{inventory[section].filter((x) => daysLeft(x.expiry) <= 30).length} партий просрочены или истекают в течение 30 дней</small></span></div><button onClick={() => setFilter('До 30 дней')}>Показать позиции <ChevronDown /></button></div>}
        <div className="data-panel"><div className="panel-head"><span>{isTransport ? 'Транспорт и запчасти' : 'Batch материалов'}</span><small>Каждая поставка учитывается отдельно</small></div><div className="table-wrap">{rows.length ? <table><thead><tr>{isTransport ? <><th>Транспорт</th><th>Stock Code</th><th>Материал</th><th>Количество</th><th>Место хранения</th><th>Обновлено</th></> : <><th>Описание материала</th><th>Stock Code / Batch</th><th>Место хранения</th><th>Количество</th><th>Срок годности</th><th>Осталось</th><th>Статус</th></>}</tr></thead><tbody>{rows.map((row, i) => isTransport ? <tr key={i} onClick={() => setSelected(row as Transport)}><td><b>{(row as Transport).vehicle}</b><small>{(row as Transport).plate} · {(row as Transport).type}</small></td><td><code>{(row as Transport).stockCode}</code></td><td>{(row as Transport).material}</td><td>{(row as Transport).quantity} EA</td><td>{(row as Transport).location}</td><td className="muted">{(row as Transport).updated}</td></tr> : <tr key={`${(row as Material).code}-${(row as Material).batch}-${i}`} onClick={() => setSelected(row as Material)}><td><b>{(row as Material).name}</b><small>{(row as Material).category}</small></td><td><code>{(row as Material).code}</code><small>Batch {(row as Material).batch}</small></td><td>{(row as Material).location}</td><td><b className="quantity">{(row as Material).qty} <span>{(row as Material).unit}</span></b></td><td><b>{(row as Material).expiry}</b></td><td className={daysLeft((row as Material).expiry) < 0 ? 'critical remaining' : 'remaining'}>{daysLeft((row as Material).expiry) < 0 ? `${Math.abs(daysLeft((row as Material).expiry))} дн. просрочено` : `${daysLeft((row as Material).expiry)} дней`}</td><td><span className={`badge ${status(daysLeft((row as Material).expiry))[1]}`}><i />{status(daysLeft((row as Material).expiry))[0]}</span></td></tr>)}</tbody></table> : <div className="empty">Ничего не найдено</div>}</div><div className="panel-foot"><span>Показано {rows.length} из {isTransport ? transport.length : inventory[section].length} Batch</span><span><Filter /> Нажмите на строку для подробностей и удаления</span></div></div>
      </div></main>
    {selected && <div className="drawer-backdrop" onClick={closeDetails}><aside className="details" onClick={(e) => e.stopPropagation()}><button className="icon-btn close" onClick={closeDetails}><X /></button>{'batch' in selected && editing ? <form className="drawer-form" onSubmit={(e) => { e.preventDefault(); updateMaterial(new FormData(e.currentTarget)) }}><span className="eyebrow">РЕДАКТИРОВАНИЕ BATCH</span><h2>Основные данные</h2><label>Описание материала<input name="name" required defaultValue={selected.name} /></label><div className="form-row"><label>Stock Code<input name="code" required defaultValue={selected.code} /></label><label>Batch<input name="batch" required defaultValue={selected.batch} /></label></div><div className="form-row"><label>Количество<input name="qty" required min="0" step="0.01" type="number" defaultValue={selected.qty} /></label><label>Единица<select name="unit" defaultValue={selected.unit}><option>KG</option><option>ROL</option><option>EA</option></select></label></div><label>Место хранения<input name="location" required defaultValue={selected.location} /></label><div className="form-row"><label>Категория<input name="category" required defaultValue={selected.category} /></label><label>Срок годности<input name="expiry" required type="date" defaultValue={selected.expiry} /></label></div><div className="drawer-form-actions"><button type="button" className="secondary" onClick={() => setEditing(false)}>Отмена</button><button type="submit" className="primary">Сохранить изменения</button></div></form> : <><span className="eyebrow">ПОДРОБНОСТИ BATCH</span><h2>{'name' in selected ? selected.name : selected.vehicle}</h2><p className="detail-code">{'code' in selected ? selected.code : selected.plate}</p><div className="detail-grid"><div className="detail-highlight"><span>Текущий остаток</span><b className="detail-quantity">{'qty' in selected ? `${selected.qty} ${selected.unit}` : `${selected.quantity} EA`}</b></div><div><span>Место хранения</span><b>{selected.location}</b></div><div><span>{'batch' in selected ? 'Batch' : 'Категория'}</span><b>{'batch' in selected ? selected.batch : selected.type}</b></div><div><span>Категория</span><b>{'category' in selected ? selected.category : selected.type}</b></div><div><span>{'expiry' in selected ? 'Срок годности' : 'Обновлено'}</span><b>{'expiry' in selected ? selected.expiry : selected.updated}</b></div>{'expiry' in selected && <div className="expiry-detail"><span>Осталось до окончания срока</span><b className={daysLeft(selected.expiry) < 0 ? 'critical' : ''}>{daysLeft(selected.expiry) < 0 ? `Просрочено на ${Math.abs(daysLeft(selected.expiry))} дней` : `${daysLeft(selected.expiry)} дней`}</b></div>}</div><div className="detail-actions">{'batch' in selected && <button className="edit-button" onClick={() => setEditing(true)}><Pencil />Редактировать</button>}<button className="primary" onClick={closeDetails}>Закрыть</button></div>{'batch' in selected && <button className="delete-link" onClick={() => deleteMaterial(selected)}>Удалить этот Batch</button>}</>}</aside></div>}
    {add && !isTransport && <div className="modal-backdrop" onClick={() => setAdd(false)}><form className="modal material-form" onSubmit={(e) => { e.preventDefault(); addMaterial(new FormData(e.currentTarget)) }} onClick={(e) => e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">НОВАЯ ПОСТАВКА · {section}</span><h2>Добавить Batch</h2><p>Одинаковый Stock Code можно добавить повторно с другим Batch и сроком.</p></div><button type="button" className="icon-btn" onClick={() => setAdd(false)}><X /></button></div><label>Описание материала<input name="name" required placeholder="Например, Ferodor 22" /></label><div className="form-row"><label>Stock Code<input name="code" required placeholder="CHEM-0001" /></label><label>Batch<input name="batch" required placeholder="BATCH-2026-01" /></label></div><div className="form-row three"><label>Количество<input name="qty" required min="0.01" step="0.01" placeholder="0" type="number" /></label><label>Единица<select name="unit" defaultValue="KG"><option>KG</option><option>ROL</option><option>EA</option></select></label><label>Срок годности<input name="expiry" required type="date" /></label></div><div className="form-row"><label>Категория<input name="category" required placeholder="Химия" /></label><label>Место хранения<input name="location" required placeholder="C-04 / Шкаф 02" /></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setAdd(false)}>Отмена</button><button type="submit" className="primary">Добавить Batch</button></div></form></div>}
  </div></div>
}
