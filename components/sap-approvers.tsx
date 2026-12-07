"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Check, Clipboard, KeyRound, Pencil, Plus, Search, Trash2, X } from "lucide-react";

type SapApprover = {
  id: string;
  employeeName: string;
  sapAccount: string;
  approvalScope: string | null;
  updatedAt: string;
};

let approversMemoryCache: SapApprover[] | null = null;
let approversRequest: Promise<SapApprover[]> | null = null;

async function responseError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Не удалось выполнить запрос.";
}

export function SapApprovers() {
  const [approvers, setApprovers] = useState(approversMemoryCache ?? []);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<SapApprover | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(!approversMemoryCache);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (approversMemoryCache) return;
    let active = true;
    if (!approversRequest) {
      approversRequest = fetch("/api/sap-approvers")
        .then(async (response) => {
          if (!response.ok) throw new Error(await responseError(response));
          return response.json() as Promise<SapApprover[]>;
        })
        .then((data) => {
          approversMemoryCache = data;
          approversRequest = null;
          return data;
        })
        .catch((reason: unknown) => {
          approversRequest = null;
          throw reason;
        });
    }
    approversRequest
      .then((data) => active && setApprovers(data))
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Не удалось загрузить список.");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("ru");
    return needle
      ? approvers.filter((item) =>
          `${item.employeeName} ${item.sapAccount} ${item.approvalScope ?? ""}`
            .toLocaleLowerCase("ru")
            .includes(needle),
        )
      : approvers;
  }, [approvers, query]);

  function updateApprovers(updater: (current: SapApprover[]) => SapApprover[]) {
    setApprovers((current) => {
      const next = updater(current);
      approversMemoryCache = next;
      return next;
    });
  }

  function openCreate() {
    setEditing(null);
    setError(null);
    setFormOpen(true);
  }

  async function saveApprover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        editing ? `/api/sap-approvers/${editing.id}` : "/api/sap-approvers",
        { method: editing ? "PATCH" : "POST", body: formData },
      );
      if (!response.ok) throw new Error(await responseError(response));
      const saved = (await response.json()) as SapApprover;
      updateApprovers((current) =>
        (editing
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]
        ).sort((a, b) => a.employeeName.localeCompare(b.employeeName, "ru")),
      );
      setFormOpen(false);
      setEditing(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить запись.");
    } finally {
      setSaving(false);
    }
  }

  async function removeApprover(item: SapApprover) {
    if (!window.confirm(`Удалить SAP-аккаунт ${item.sapAccount}?`)) return;
    try {
      const response = await fetch(`/api/sap-approvers/${item.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await responseError(response));
      updateApprovers((current) => current.filter((approver) => approver.id !== item.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось удалить запись.");
    }
  }

  async function copyAccount(account: string) {
    try {
      await navigator.clipboard.writeText(account);
      setCopied(account);
      window.setTimeout(() => setCopied(null), 1400);
    } catch {
      setError("Не удалось скопировать SAP-аккаунт.");
    }
  }

  return (
    <>
      <div className="page-intro sap-approvers-intro">
        <div>
          <span className="eyebrow">ЛИЧНЫЙ СПРАВОЧНИК</span>
          <h2>SAP-согласующие</h2>
          <p>Сотрудник, его SAP-аккаунт и область согласования.</p>
        </div>
        <button className="secondary add-button" onClick={openCreate}>
          <span className="add-button-icon"><Plus /></span>
          Добавить сотрудника
        </button>
      </div>

      <label className="search search-large sap-approvers-search">
        <Search />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск по фамилии, SAP-аккаунту или согласованию" />
      </label>
      {error && !formOpen && <p className="catalog-error" role="alert">{error}</p>}

      <section className="sap-approvers-panel">
        <div className="sap-approvers-panel-head">
          <span><KeyRound /></span>
          <div><b>Справочник SAP-аккаунтов</b><small>{approvers.length} записей</small></div>
        </div>
        {loading ? (
          <div className="catalog-empty">Загружаем список…</div>
        ) : filtered.length ? (
          <div className="sap-approvers-table-wrap">
            <table className="sap-approvers-table">
              <thead><tr><th>СОТРУДНИК</th><th>SAP-АККАУНТ</th><th>КТО / ЧТО СОГЛАСУЕТ</th><th /></tr></thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td><b>{item.employeeName}</b></td>
                    <td>
                      <button className="sap-account-copy" onClick={() => void copyAccount(item.sapAccount)} title="Скопировать SAP-аккаунт">
                        <code>{item.sapAccount}</code>{copied === item.sapAccount ? <Check /> : <Clipboard />}
                      </button>
                    </td>
                    <td>{item.approvalScope || <span className="muted">Не указано</span>}</td>
                    <td className="sap-approver-actions">
                      <button className="icon-btn" aria-label="Изменить" onClick={() => { setEditing(item); setError(null); setFormOpen(true); }}><Pencil /></button>
                      <button className="icon-btn sap-approver-delete" aria-label="Удалить" onClick={() => void removeApprover(item)}><Trash2 /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="catalog-empty">
            <h3>{query ? "Ничего не найдено" : "Справочник пока пуст"}</h3>
            <p>{query ? "Проверьте фамилию или SAP-аккаунт." : "Добавьте сотрудника и его имя пользователя в SAP."}</p>
            {!query && <button className="primary" onClick={openCreate}><Plus /> Добавить сотрудника</button>}
          </div>
        )}
      </section>

      {formOpen && (
        <div className="modal-backdrop" onClick={() => setFormOpen(false)}>
          <form className="modal material-form sap-approver-form" onSubmit={saveApprover} onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <div><span className="eyebrow">{editing ? "РЕДАКТИРОВАНИЕ" : "НОВАЯ ЗАПИСЬ"}</span><h2>{editing ? "Изменить SAP-согласующего" : "Добавить SAP-согласующего"}</h2></div>
              <button type="button" className="icon-btn" aria-label="Закрыть" onClick={() => setFormOpen(false)}><X /></button>
            </div>
            <label>Имя и фамилия сотрудника<input name="employeeName" required maxLength={180} placeholder="Арман Асатов" defaultValue={editing?.employeeName ?? ""} /></label>
            <label>SAP-аккаунт<input name="sapAccount" required maxLength={120} placeholder="Asatova" defaultValue={editing?.sapAccount ?? ""} /></label>
            <label>Какие согласования выполняет<input name="approvalScope" maxLength={240} placeholder="Например: заявки на закупку" defaultValue={editing?.approvalScope ?? ""} /></label>
            {error && <p className="catalog-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => setFormOpen(false)}>Отмена</button>
              <button className="primary" disabled={saving}>{saving ? "Сохраняем…" : "Сохранить"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
