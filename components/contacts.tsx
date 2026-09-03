"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Check,
  ContactRound,
  Copy,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

type Contact = {
  id: string;
  name: string;
  email: string;
  phone1Label: string | null;
  phone1: string | null;
  phone2Label: string | null;
  phone2: string | null;
  phone3Label: string | null;
  phone3: string | null;
  updatedAt: string;
};

let contactsMemoryCache: Contact[] | null = null;
let contactsRequest: Promise<Contact[]> | null = null;

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

function phonesOf(contact: Contact) {
  return ([1, 2, 3] as const).flatMap((slot) => {
    const number = contact[`phone${slot}`];
    if (!number) return [];
    return [{ label: contact[`phone${slot}Label`] || "Телефон", number }];
  });
}

export function Contacts() {
  const [contacts, setContacts] = useState(contactsMemoryCache ?? []);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Contact | null>(null);
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [loading, setLoading] = useState(!contactsMemoryCache);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (contactsMemoryCache) return;
    let active = true;
    if (!contactsRequest) {
      contactsRequest = fetch("/api/contacts")
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<Contact[]>;
        })
        .then((data) => {
          contactsMemoryCache = data;
          contactsRequest = null;
          return data;
        })
        .catch((reason: unknown) => {
          contactsRequest = null;
          throw reason;
        });
    }
    contactsRequest
      .then((data) => active && setContacts(data))
      .catch(
        (reason: unknown) =>
          active &&
          setError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить контакты",
          ),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return contacts;
    return contacts.filter((contact) =>
      `${contact.name} ${contact.email} ${phonesOf(contact)
        .map((phone) => `${phone.label} ${phone.number}`)
        .join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  }, [contacts, query]);

  function updateContacts(updater: (current: Contact[]) => Contact[]) {
    setContacts((current) => {
      const next = updater(current);
      contactsMemoryCache = next;
      return next;
    });
  }

  async function copyValue(value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(value);
    window.setTimeout(() => setCopied(null), 1400);
  }

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formMode === "edit" && !selected) return;
    setSaving(true);
    setError(null);
    const response = await fetch(
      formMode === "edit" ? `/api/contacts/${selected!.id}` : "/api/contacts",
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
    const saved = (await response.json()) as Contact;
    updateContacts((current) =>
      (formMode === "edit"
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [...current, saved]
      ).sort((a, b) => a.name.localeCompare(b.name, "ru")),
    );
    setSelected(saved);
    setFormMode(null);
    setSaving(false);
  }

  async function removeContact(contact: Contact) {
    if (!window.confirm(`Удалить контакт «${contact.name}»?`)) return;
    const response = await fetch(`/api/contacts/${contact.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    updateContacts((current) =>
      current.filter((item) => item.id !== contact.id),
    );
    setSelected(null);
  }

  return (
    <>
      <div className="page-intro contacts-intro">
        <div>
          <span className="eyebrow">ЛИЧНЫЙ СПРАВОЧНИК</span>
          <h2>Контакты</h2>
          <p>Email и телефоны сотрудников, отделов и подрядчиков.</p>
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
          Добавить контакт
        </button>
      </div>

      <label className="search search-large contacts-search">
        <Search />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по имени, назначению, email или телефону"
        />
      </label>
      {error && !formMode && (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      )}

      <div className="contacts-panel">
        <div className="contacts-panel-head">
          <span>
            <ContactRound />
          </span>
          <div>
            <b>Адресная книга</b>
            <small>{contacts.length} контактов</small>
          </div>
        </div>
        {loading ? (
          <div className="catalog-empty">Загружаем данные…</div>
        ) : filtered.length ? (
          <div className="contacts-table-wrap">
            <table className="contacts-table">
              <thead>
                <tr>
                  <th>Кому принадлежит</th>
                  <th>Email</th>
                  <th>Телефоны</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((contact) => (
                  <tr key={contact.id} onClick={() => setSelected(contact)}>
                    <td>
                      <b>{contact.name}</b>
                    </td>
                    <td>
                      <button
                        className="contact-copy email"
                        onClick={(event) => {
                          event.stopPropagation();
                          void copyValue(contact.email);
                        }}
                      >
                        <Mail /> <span>{contact.email}</span>
                        {copied === contact.email ? <Check /> : <Copy />}
                      </button>
                    </td>
                    <td>
                      <div className="contact-phone-list">
                        {phonesOf(contact).length ? (
                          phonesOf(contact).map((phone) => (
                            <button
                              className="contact-phone-chip"
                              key={`${phone.label}-${phone.number}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                void copyValue(phone.number);
                              }}
                            >
                              <span>{phone.label}</span>
                              <b>{phone.number}</b>
                              {copied === phone.number ? <Check /> : <Copy />}
                            </button>
                          ))
                        ) : (
                          <span className="contact-empty-value">
                            Не указаны
                          </span>
                        )}
                      </div>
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
            <h3>Контактов пока нет</h3>
            <p>Добавьте первую запись в адресную книгу.</p>
          </div>
        )}
      </div>

      {selected && !formMode && (
        <div className="drawer-backdrop" onClick={() => setSelected(null)}>
          <aside
            className="details contact-details"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn close"
              onClick={() => setSelected(null)}
            >
              <X />
            </button>
            <span className="eyebrow">КОНТАКТ</span>
            <h2>{selected.name}</h2>
            <button
              className="contact-detail-value"
              onClick={() => void copyValue(selected.email)}
            >
              <span>
                <Mail /> EMAIL
              </span>
              <b>{selected.email}</b>
              {copied === selected.email ? <Check /> : <Copy />}
            </button>
            <div className="contact-detail-phones">
              <span className="contact-detail-label">
                <Phone /> ТЕЛЕФОНЫ
              </span>
              {phonesOf(selected).length ? (
                phonesOf(selected).map((phone) => (
                  <button
                    key={`${phone.label}-${phone.number}`}
                    onClick={() => void copyValue(phone.number)}
                  >
                    <span>{phone.label}</span>
                    <b>{phone.number}</b>
                    {copied === phone.number ? <Check /> : <Copy />}
                  </button>
                ))
              ) : (
                <p>Не указаны</p>
              )}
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
                onClick={() => removeContact(selected)}
              >
                <Trash2 />
                Удалить
              </button>
            </div>
          </aside>
        </div>
      )}

      {formMode && (
        <div className="modal-backdrop">
          <form
            className="modal material-form contact-form"
            onSubmit={saveContact}
          >
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {formMode === "edit" ? "РЕДАКТИРОВАНИЕ" : "НОВЫЙ КОНТАКТ"}
                </span>
                <h2>
                  {formMode === "edit"
                    ? "Изменить контакт"
                    : "Добавить контакт"}
                </h2>
                <p>Основная почта и до трёх телефонных номеров.</p>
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
              Чья почта / имя / назначение
              <input
                name="name"
                required
                autoFocus
                placeholder="Экспедитор или Василий Гудомаров"
                defaultValue={formMode === "edit" ? selected?.name : ""}
              />
            </label>
            <label>
              Email
              <input
                name="email"
                type="email"
                required
                placeholder="expeditor@company.com"
                defaultValue={formMode === "edit" ? selected?.email : ""}
              />
            </label>
            <div className="form-section-label second">
              <b>ТЕЛЕФОНЫ · ДО 3 НОМЕРОВ</b>
              <span>Можно оставить пустыми</span>
            </div>
            {([1, 2, 3] as const).map((slot) => (
              <div className="contact-phone-fields" key={slot}>
                <label>
                  Тип телефона {slot}
                  <input
                    name={`phone${slot}Label`}
                    placeholder={
                      slot === 1 ? "Рабочий" : slot === 2 ? "Личный" : "Сотовый"
                    }
                    defaultValue={
                      formMode === "edit"
                        ? (selected?.[`phone${slot}Label`] ?? "")
                        : ""
                    }
                  />
                </label>
                <label>
                  Номер {slot}
                  <input
                    name={`phone${slot}`}
                    type="tel"
                    placeholder="+7 700 000 00 00"
                    defaultValue={
                      formMode === "edit"
                        ? (selected?.[`phone${slot}`] ?? "")
                        : ""
                    }
                  />
                </label>
              </div>
            ))}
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
                {saving ? "Сохраняем…" : "Сохранить контакт"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
