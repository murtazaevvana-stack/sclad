"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";

type CostCenter = {
  id: string;
  code: string;
  objectName: string;
  employees: string | null;
  updatedAt: string;
};

let centersMemoryCache: CostCenter[] | null = null;
let centersRequest: Promise<CostCenter[]> | null = null;

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

export function CostCenters() {
  const [centers, setCenters] = useState(centersMemoryCache ?? []);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<CostCenter | null>(null);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [loading, setLoading] = useState(!centersMemoryCache);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (centersMemoryCache) return;
    let active = true;
    if (!centersRequest) {
      centersRequest = fetch("/api/cost-centers")
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<CostCenter[]>;
        })
        .then((data) => {
          centersMemoryCache = data;
          centersRequest = null;
          return data;
        })
        .catch((reason: unknown) => {
          centersRequest = null;
          throw reason;
        });
    }
    centersRequest
      .then((data) => active && setCenters(data))
      .catch(
        (reason: unknown) =>
          active &&
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить справочник",
          ),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return centers;
    return centers.filter((center) =>
      `${center.code} ${center.objectName} ${center.employees ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [centers, query]);

  function updateCenters(updater: (current: CostCenter[]) => CostCenter[]) {
    setCenters((current) => {
      const next = updater(current);
      centersMemoryCache = next;
      return next;
    });
  }

  async function saveCenter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formMode === "edit" && !selected) return;
    setSaving(true);
    setError(null);
    const response = await fetch(
      formMode === "edit"
        ? `/api/cost-centers/${selected!.id}`
        : "/api/cost-centers",
      {
        method: formMode === "edit" ? "PATCH" : "POST",
        body: new FormData(event.currentTarget),
      },
    );
    if (!response.ok) {
      setError(await readError(response));
      setSaving(false);
      return;
    }
    const saved = (await response.json()) as CostCenter;
    updateCenters((current) =>
      formMode === "edit"
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [...current, saved].sort((a, b) =>
            a.code.localeCompare(b.code, "en", { numeric: true }),
          ),
    );
    setSelected(saved);
    setFormMode(null);
    setSaving(false);
  }

  async function removeCenter(center: CostCenter) {
    if (!window.confirm(`Удалить центр затрат ${center.code}?`)) return;
    const response = await fetch(`/api/cost-centers/${center.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    updateCenters((current) => current.filter((item) => item.id !== center.id));
    setSelected(null);
  }

  return (
    <>
      <div className="page-intro cost-center-intro">
        <div>
          <span className="eyebrow">ЛИЧНЫЙ СПРАВОЧНИК</span>
          <h2>Центры затрат</h2>
          <p>Код, объект или отдел и закреплённые сотрудники.</p>
        </div>
        <button
          className="secondary add-button"
          onClick={() => {
            setSelected(null);
            setError(null);
            setFormMode("create");
          }}
        >
          <span className="add-button-icon">
            <Plus />
          </span>
          Добавить центр
        </button>
      </div>

      <label className="search search-large cost-center-search">
        <Search />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по коду, объекту или сотруднику"
        />
      </label>
      {error && !formMode && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}

      <div className="cost-center-panel">
        <div className="cost-center-panel-head">
          <span>
            <Building2 />
          </span>
          <div>
            <b>Справочник</b>
            <small>{centers.length} центров затрат</small>
          </div>
        </div>
        {loading ? (
          <div className="catalog-empty">Загружаем данные…</div>
        ) : filtered.length ? (
          <div className="cost-center-table-wrap">
            <table className="cost-center-table">
              <thead>
                <tr>
                  <th>Центр затрат</th>
                  <th>Объект / отдел</th>
                  <th>Сотрудники</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((center) => (
                  <tr key={center.id} onClick={() => setSelected(center)}>
                    <td>
                      <code>{center.code}</code>
                    </td>
                    <td>
                      <b>{center.objectName}</b>
                    </td>
                    <td>
                      <span className="center-employees">
                        <Users />
                        {center.employees || "Не указаны"}
                      </span>
                    </td>
                    <td>
                      <Pencil />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="catalog-empty">
            <h3>Ничего не найдено</h3>
            <p>Добавьте первый центр затрат.</p>
          </div>
        )}
      </div>

      {selected && !formMode && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <aside
            className="details cost-center-details"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setSelected(null)}
            >
              <X />
            </button>
            <span className="eyebrow">ЦЕНТР ЗАТРАТ</span>
            <code className="center-detail-code">{selected.code}</code>
            <div className="center-detail-block">
              <span>ОБЪЕКТ / ОТДЕЛ</span>
              <b>{selected.objectName}</b>
            </div>
            <div className="center-detail-block">
              <span>СОТРУДНИКИ</span>
              <p>{selected.employees || "Не указаны"}</p>
            </div>
            <div className="detail-actions">
              <button
                className="edit-button"
                onClick={() => setFormMode("edit")}
              >
                <Pencil />
                Редактировать
              </button>
              <button
                className="delete-link"
                onClick={() => removeCenter(selected)}
              >
                <Trash2 />
                Удалить
              </button>
            </div>
          </aside>
        </div>
      )}

      {formMode && (
        <div className="modal-backdrop" onClick={() => setFormMode(null)}>
          <form
            className="modal material-form cost-center-form"
            onSubmit={saveCenter}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {formMode === "edit" ? "РЕДАКТИРОВАНИЕ" : "НОВАЯ ЗАПИСЬ"}
                </span>
                <h2>
                  {formMode === "edit"
                    ? "Изменить центр"
                    : "Добавить центр затрат"}
                </h2>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFormMode(null)}
              >
                <X />
              </button>
            </div>
            <label>
              Код центра затрат
              <input
                name="code"
                required
                autoFocus
                placeholder="181000"
                defaultValue={formMode === "edit" ? selected?.code : ""}
              />
            </label>
            <label>
              Объект / отдел
              <input
                name="objectName"
                required
                placeholder="МОК или отдел СБ"
                defaultValue={formMode === "edit" ? selected?.objectName : ""}
              />
            </label>
            <label>
              Сотрудники
              <textarea
                name="employees"
                rows={5}
                placeholder="Василий Гудомаров&#10;Следующий сотрудник"
                defaultValue={
                  formMode === "edit" ? (selected?.employees ?? "") : ""
                }
              />
            </label>
            {error && (
              <p className="catalog-error" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="secondary"
                onClick={() => setFormMode(null)}
              >
                Отмена
              </button>
              <button className="primary" disabled={saving}>
                {saving ? "Сохраняем…" : "Сохранить"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
