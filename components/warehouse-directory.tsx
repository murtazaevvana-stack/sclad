"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Building2, Mail, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";

type WarehouseEntry = {
  id: string;
  code: string;
  name: string;
  supervisorName: string | null;
  supervisorEmail: string | null;
  responsibleName: string | null;
  responsibleEmail: string | null;
  updatedAt: string;
};

let directoryMemoryCache: WarehouseEntry[] | null = null;
let directoryRequest: Promise<WarehouseEntry[]> | null = null;

async function responseError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Не удалось выполнить запрос.";
}

export function WarehouseDirectory() {
  const [entries, setEntries] = useState(directoryMemoryCache ?? []);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<WarehouseEntry | null>(null);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [loading, setLoading] = useState(!directoryMemoryCache);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (directoryMemoryCache) return;
    let active = true;
    if (!directoryRequest) {
      directoryRequest = fetch("/api/warehouse-directory")
        .then(async (response) => {
          if (!response.ok) throw new Error(await responseError(response));
          return response.json() as Promise<WarehouseEntry[]>;
        })
        .then((data) => {
          directoryMemoryCache = data;
          directoryRequest = null;
          return data;
        })
        .catch((reason: unknown) => {
          directoryRequest = null;
          throw reason;
        });
    }
    directoryRequest
      .then((data) => active && setEntries(data))
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить список складов.",
          );
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("ru");
    if (!needle) return entries;
    return entries.filter((entry) =>
      [
        entry.code,
        entry.name,
        entry.supervisorName,
        entry.supervisorEmail,
        entry.responsibleName,
        entry.responsibleEmail,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("ru")
        .includes(needle),
    );
  }, [entries, query]);

  function updateEntries(updater: (current: WarehouseEntry[]) => WarehouseEntry[]) {
    setEntries((current) => {
      const next = updater(current);
      directoryMemoryCache = next;
      return next;
    });
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formMode === "edit" && !selected) return;
    setSaving(true);
    setError(null);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch(
        formMode === "edit"
          ? `/api/warehouse-directory/${selected!.id}`
          : "/api/warehouse-directory",
        {
          method: formMode === "edit" ? "PATCH" : "POST",
          body: formData,
        },
      );
      if (!response.ok) throw new Error(await responseError(response));
      const saved = (await response.json()) as WarehouseEntry;
      updateEntries((current) =>
        formMode === "edit"
          ? current
              .map((entry) => (entry.id === saved.id ? saved : entry))
              .sort((a, b) => a.code.localeCompare(b.code, "ru", { numeric: true }))
          : [...current, saved].sort((a, b) =>
              a.code.localeCompare(b.code, "ru", { numeric: true }),
            ),
      );
      setSelected(saved);
      setFormMode(null);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не удалось сохранить склад.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entry: WarehouseEntry) {
    if (!window.confirm(`Удалить склад ${entry.code} · ${entry.name}?`)) return;
    setError(null);
    try {
      const response = await fetch(`/api/warehouse-directory/${entry.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await responseError(response));
      updateEntries((current) => current.filter((item) => item.id !== entry.id));
      setSelected(null);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не удалось удалить склад.",
      );
    }
  }

  function openCreate() {
    setSelected(null);
    setError(null);
    setFormMode("create");
  }

  return (
    <>
      <div className="page-intro warehouse-directory-intro">
        <div>
          <span className="eyebrow">ЛИЧНЫЙ СПРАВОЧНИК</span>
          <h2>Склады</h2>
          <p>Код, название, супервизор и ответственный сотрудник.</p>
        </div>
        <button className="secondary add-button" onClick={openCreate}>
          <span className="add-button-icon"><Plus /></span>
          Добавить склад
        </button>
      </div>

      <label className="search search-large warehouse-directory-search">
        <Search />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по коду, названию, имени или email"
        />
      </label>
      {error && !formMode && <p className="catalog-error" role="alert">{error}</p>}

      <section className="warehouse-directory-panel">
        <div className="warehouse-directory-panel-head">
          <span><Building2 /></span>
          <div>
            <b>Реестр складов</b>
            <small>{entries.length} {entries.length === 1 ? "запись" : "записей"}</small>
          </div>
        </div>
        {loading ? (
          <div className="catalog-empty">Загружаем список…</div>
        ) : filtered.length ? (
          <div className="warehouse-directory-table-wrap">
            <table className="warehouse-directory-table">
              <thead>
                <tr>
                  <th>КОД</th>
                  <th>СКЛАД</th>
                  <th>СУПЕРВИЗОР</th>
                  <th>ОТВЕТСТВЕННЫЙ</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => (
                  <tr key={entry.id} onClick={() => setSelected(entry)}>
                    <td><code>{entry.code}</code></td>
                    <td><b>{entry.name}</b></td>
                    <td>
                      <span className="warehouse-directory-person">
                        <Users />
                        <span>{entry.supervisorName || "Не указан"}
                          {entry.supervisorEmail && <small>{entry.supervisorEmail}</small>}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className="warehouse-directory-person">
                        <Users />
                        <span>{entry.responsibleName || "Не указан"}
                          {entry.responsibleEmail && <small>{entry.responsibleEmail}</small>}
                        </span>
                      </span>
                    </td>
                    <td><Pencil /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="catalog-empty">
            <h3>{query ? "Ничего не найдено" : "Справочник пока пуст"}</h3>
            <p>{query ? "Попробуйте другой запрос." : "Добавьте первый склад: например, код 112 и название HQ."}</p>
            {!query && <button className="primary" onClick={openCreate}><Plus /> Добавить склад</button>}
          </div>
        )}
      </section>

      {selected && !formMode && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <aside className="details warehouse-directory-details" onClick={(event) => event.stopPropagation()}>
            <button className="icon-btn close" onClick={() => setSelected(null)} aria-label="Закрыть"><X /></button>
            <span className="eyebrow">КАРТОЧКА СКЛАДА</span>
            <code className="warehouse-directory-code">{selected.code}</code>
            <h2>{selected.name}</h2>
            <div className="warehouse-directory-detail-block">
              <span>СУПЕРВИЗОР</span>
              <b>{selected.supervisorName || "Не указан"}</b>
              {selected.supervisorEmail && <a href={`mailto:${selected.supervisorEmail}`}><Mail />{selected.supervisorEmail}</a>}
            </div>
            <div className="warehouse-directory-detail-block">
              <span>ОТВЕТСТВЕННЫЙ СОТРУДНИК</span>
              <b>{selected.responsibleName || "Не указан"}</b>
              {selected.responsibleEmail && <a href={`mailto:${selected.responsibleEmail}`}><Mail />{selected.responsibleEmail}</a>}
            </div>
            <div className="detail-actions">
              <button className="edit-button" onClick={() => { setError(null); setFormMode("edit"); }}><Pencil /> Изменить</button>
              <button className="delete-link" onClick={() => void removeEntry(selected)}><Trash2 /> Удалить</button>
            </div>
          </aside>
        </div>
      )}

      {formMode && (
        <div className="modal-backdrop" onClick={() => setFormMode(null)}>
          <form className="modal material-form warehouse-directory-form" onSubmit={saveEntry} onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">{formMode === "edit" ? "РЕДАКТИРОВАНИЕ" : "НОВАЯ ЗАПИСЬ"}</span>
                <h2>{formMode === "edit" ? "Изменить склад" : "Добавить склад"}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setFormMode(null)} aria-label="Закрыть"><X /></button>
            </div>
            <div className="warehouse-directory-form-grid">
              <label>Код склада<input name="code" required maxLength={40} placeholder="112 или K112" defaultValue={formMode === "edit" ? selected?.code : ""} /></label>
              <label>Название склада<input name="name" required maxLength={180} placeholder="HQ" defaultValue={formMode === "edit" ? selected?.name : ""} /></label>
            </div>
            <div className="warehouse-directory-form-section"><Users /><b>Супервизор</b></div>
            <div className="warehouse-directory-form-grid">
              <label>Имя супервизора<input name="supervisorName" maxLength={160} placeholder="Имя и фамилия" defaultValue={formMode === "edit" ? selected?.supervisorName ?? "" : ""} /></label>
              <label>Email супервизора<input name="supervisorEmail" type="email" maxLength={254} placeholder="name@example.com" defaultValue={formMode === "edit" ? selected?.supervisorEmail ?? "" : ""} /></label>
            </div>
            <div className="warehouse-directory-form-section"><Users /><b>Ответственный сотрудник</b></div>
            <div className="warehouse-directory-form-grid">
              <label>Имя сотрудника<input name="responsibleName" maxLength={160} placeholder="Имя и фамилия" defaultValue={formMode === "edit" ? selected?.responsibleName ?? "" : ""} /></label>
              <label>Email сотрудника<input name="responsibleEmail" type="email" maxLength={254} placeholder="name@example.com" defaultValue={formMode === "edit" ? selected?.responsibleEmail ?? "" : ""} /></label>
            </div>
            {error && <p className="catalog-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setFormMode(null)}>Отмена</button>
              <button className="primary" disabled={saving}>{saving ? "Сохраняем…" : "Сохранить склад"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
