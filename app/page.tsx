"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Building2,
  ContactRound,
  Check,
  ClipboardList,
  CircleAlert,
  BookOpen,
  ChevronDown,
  Clock3,
  Filter,
  FileText,
  ImageIcon,
  KeyRound,
  LogOut,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  Pencil,
  Plus,
  Search,
  Sun,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import { logoutAction } from "./login/actions";
import { TransportCatalog } from "@/components/transport-catalog";
import { MaterialDocuments } from "@/components/material-documents";
import { CostCenters } from "@/components/cost-centers";
import { Contacts } from "@/components/contacts";
import { WarehouseDirectory } from "@/components/warehouse-directory";
import { SapApprovers } from "@/components/sap-approvers";
import { Tasks } from "@/components/tasks";
import { CriticalMaterials } from "@/components/critical-materials";
import { OperationsOverview } from "@/components/operations-overview";
import { WarehouseSupplies } from "@/components/warehouse-supplies";
import {
  ConsumerCatalog,
  type ConsumerWarehouseCode,
} from "@/components/consumer-catalog";

type StorageSection = "K301" | "K411";
type Section =
  | StorageSection
  | "K506"
  | ConsumerWarehouseCode
  | "COST_CENTERS"
  | "CONTACTS"
  | "WAREHOUSES"
  | "SAP_APPROVERS"
  | "TASKS"
  | "CRITICAL_MATERIALS"
  | "OVERVIEW"
  | "SUPPLIES";
type Material = {
  id: string;
  materialId: string;
  code: string;
  name: string;
  descriptionEn: string | null;
  category: string;
  location: string;
  qty: number;
  unit: "KG" | "ROL" | "EA" | "M";
  expiry: string;
  batch: string;
  hasImage: boolean;
  imageSlots: [boolean, boolean, boolean];
  updatedAt: string;
  isCritical?: boolean;
  criticalMinimum?: number | null;
  isCatalogOnly?: boolean;
};
type TaskNotification = { id: string; type: "REMINDER" | "OVERDUE"; createdAt: string; task: { id: string; title: string; status: string } };
type Transport = {
  vehicle: string;
  plate: string;
  type: string;
  stockCode: string;
  material: string;
  quantity: number;
  location: string;
  updated: string;
};
const initialMaterials: Record<StorageSection, Material[]> = {
  K301: [],
  K411: [],
};
const transport: Transport[] = [];
function daysLeft(date: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil(
    (new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86400000,
  );
}
function status(days: number): [string, string] {
  if (Number.isNaN(days)) return ["Карточка материала", "catalog"];
  return days > 60
    ? ["Срок в норме", "success"]
    : days > 30
      ? ["До 60 дней", "warning"]
      : days >= 0
        ? ["До 30 дней", "danger"]
        : ["Просрочено", "critical"];
}
async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  return payload?.error ?? "Произошла ошибка";
}

function getMaterialImageSlots(material: Material) {
  return material.imageSlots ?? [material.hasImage, false, false];
}

function getFirstMaterialImageSlot(material: Material) {
  const index = getMaterialImageSlots(material).findIndex(Boolean);
  return index < 0 ? 1 : index + 1;
}

function InventoryMaterialImage({
  material,
  slot = getFirstMaterialImageSlot(material),
}: {
  material: Material;
  slot?: number;
}) {
  return (
    <span className="inventory-material-image">
      <ImageIcon />
      {getMaterialImageSlots(material)[slot - 1] && (
        <img
          src={`/api/catalog-images/${material.materialId}?slot=${slot}&v=${encodeURIComponent(material.updatedAt)}`}
          alt={material.name}
          loading="lazy"
        />
      )}
    </span>
  );
}

export default function Home() {
  const [inventory, setInventory] = useState(initialMaterials);
  const [section, setSection] = useState<Section>("K301");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Все статусы");
  const [dark, setDark] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [selected, setSelected] = useState<Material | Transport | null>(null);
  const [editing, setEditing] = useState(false);
  const [add, setAdd] = useState(false);
  const [addCatalogOnly, setAddCatalogOnly] = useState(false);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [materialImagePreview, setMaterialImagePreview] = useState<
    number | null
  >(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [taskNotifications, setTaskNotifications] = useState<TaskNotification[]>([]);
  const loadedWarehouses = useRef(new Set<StorageSection>());
  const warehouseRequests = useRef(
    new Map<StorageSection, Promise<Material[]>>(),
  );
  const [sortOrder, setSortOrder] = useState("EXPIRY_ASC");
  const isTransport = section === "K506";
  const isConsumerCatalog =
    section === "K315" || section === "K316" || section === "SELLENO";
  const isStorage = section === "K301" || section === "K411";
  const isCostCenters = section === "COST_CENTERS";
  const isContacts = section === "CONTACTS";
  const isWarehouseDirectory = section === "WAREHOUSES";
  const isSapApprovers = section === "SAP_APPROVERS";
  const isTasks = section === "TASKS";
  const isCriticalMaterials = section === "CRITICAL_MATERIALS";
  const isOverview = section === "OVERVIEW";
  const isSupplies = section === "SUPPLIES";
  const inventorySection: StorageSection = isStorage ? section : "K301";
  const sectionLabel =
    isOverview
      ? "Складской контроль"
      : isSupplies
        ? "Справочники"
    : section === "SELLENO"
      ? "Силлено"
      : section === "COST_CENTERS"
        ? "Справочники"
        : section === "CONTACTS"
          ? "Справочники"
          : section === "WAREHOUSES"
            ? "Справочники"
          : section === "SAP_APPROVERS"
            ? "Справочники"
          : section === "TASKS"
            ? "Личный раздел"
            : section === "CRITICAL_MATERIALS"
              ? "Складской контроль"
            : section;

  useEffect(() => {
    if (!notificationsOpen) return;
    fetch("/api/tasks/notifications", { cache: "no-store" })
      .then((response) => response.ok ? response.json() as Promise<TaskNotification[]> : [])
      .then(setTaskNotifications)
      .catch(() => undefined);
  }, [notificationsOpen]);

  useEffect(() => {
    const refreshCritical = () => {
      for (const code of ["K301", "K411"] as const) loadedWarehouses.current.delete(code);
      const current = section;
      if (current === "K301" || current === "K411") {
        fetch(`/api/inventory?warehouse=${current}`, { cache: "no-store" })
          .then((response) => response.ok ? response.json() as Promise<Material[]> : null)
          .then((data) => { if (data) { setInventory((items) => ({ ...items, [current]: data })); loadedWarehouses.current.add(current); } })
          .catch(() => undefined);
      }
    };
    window.addEventListener("sclad:critical-updated", refreshCritical);
    return () => window.removeEventListener("sclad:critical-updated", refreshCritical);
  }, [section]);

  useEffect(() => {
    if (section !== "K301" && section !== "K411") return;
    const warehouseCode = section;
    if (loadedWarehouses.current.has(warehouseCode)) {
      setInventoryLoading(false);
      setInventoryError(null);
      return;
    }
    let active = true;
    setInventoryLoading(true);
    setInventoryError(null);
    let request = warehouseRequests.current.get(warehouseCode);
    if (!request) {
      request = fetch(`/api/inventory?warehouse=${warehouseCode}`)
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<Material[]>;
        })
        .then((data) => {
          setInventory((current) => ({ ...current, [warehouseCode]: data }));
          loadedWarehouses.current.add(warehouseCode);
          warehouseRequests.current.delete(warehouseCode);
          return data;
        })
        .catch((reason: unknown) => {
          warehouseRequests.current.delete(warehouseCode);
          throw reason;
        });
      warehouseRequests.current.set(warehouseCode, request);
    }
    request
      .then(() => undefined)
      .catch((reason: unknown) => {
        if (active)
          setInventoryError(
            reason instanceof Error
              ? reason.message
              : "Не удалось загрузить склад",
          );
      })
      .finally(() => {
        if (active) setInventoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section]);

  useEffect(() => {
    for (const warehouseCode of ["K301", "K411"] as const) {
      if (
        loadedWarehouses.current.has(warehouseCode) ||
        warehouseRequests.current.has(warehouseCode)
      )
        continue;
      const request = fetch(`/api/inventory?warehouse=${warehouseCode}`)
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response));
          return response.json() as Promise<Material[]>;
        })
        .then((data) => {
          setInventory((current) => ({ ...current, [warehouseCode]: data }));
          loadedWarehouses.current.add(warehouseCode);
          warehouseRequests.current.delete(warehouseCode);
          return data;
        })
        .catch((reason: unknown) => {
          warehouseRequests.current.delete(warehouseCode);
          throw reason;
        });
      warehouseRequests.current.set(warehouseCode, request);
      request.catch(() => undefined);
    }
  }, []);

  const rows = useMemo(() => {
    if (!isStorage)
      return transport.filter((item) =>
        `${item.vehicle} ${item.plate} ${item.stockCode} ${item.material}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      );
    const result = inventory[inventorySection]
      .filter((item) =>
        `${item.code} ${item.name} ${item.location} ${item.batch}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
      .filter(
        (item) =>
          filter === "Все статусы" ||
          (filter === "Требует внимания"
            ? daysLeft(item.expiry) <= 60
            : status(daysLeft(item.expiry))[0] === filter),
      );
    return [...result].sort((a, b) => {
      if (a.isCatalogOnly !== b.isCatalogOnly) return a.isCatalogOnly ? 1 : -1;
      if (sortOrder === "EXPIRY_DESC") return b.expiry.localeCompare(a.expiry);
      if (sortOrder === "NAME_ASC") return a.name.localeCompare(b.name, "ru");
      if (sortOrder === "CODE_ASC")
        return a.code.localeCompare(b.code, "en", { numeric: true });
      return a.expiry.localeCompare(b.expiry);
    });
  }, [query, filter, isStorage, inventory, inventorySection, sortOrder]);
  const heading = isOverview
    ? "Обзор склада"
    : isSupplies
      ? "Принадлежности"
    : isTransport
    ? "Транспорт"
    : isCostCenters
      ? "Центры затрат"
      : isContacts
        ? "Контакты"
        : isWarehouseDirectory
          ? "Склады"
        : isSapApprovers
          ? "SAP-согласующие"
        : isTasks
          ? "Мои задачи"
          : isCriticalMaterials
            ? "Критические материалы"
        : isConsumerCatalog
          ? "Постоянные материалы"
          : section === "K301"
            ? "Материалы"
            : "Материалы и химия";
  const attentionCount = inventory[inventorySection].filter(
    (item) => !item.isCatalogOnly && daysLeft(item.expiry) <= 60,
  ).length;
  const expiryNotifications = useMemo(
    () =>
      (["K301", "K411"] as const)
        .flatMap((warehouse) =>
          inventory[warehouse].map((material) => ({ warehouse, material })),
        )
        .filter(({ material }) => !material.isCatalogOnly && daysLeft(material.expiry) <= 60)
        .sort(
          (a, b) => daysLeft(a.material.expiry) - daysLeft(b.material.expiry),
        ),
    [inventory],
  );
  const urgentNotifications = expiryNotifications.filter(
    ({ material }) => daysLeft(material.expiry) <= 2,
  ).length;

  async function addMaterial(formData: FormData) {
    if (!isStorage) return;
    const warehouseCode = section;
    setSaving(true);
    setInventoryError(null);
    formData.set("warehouseCode", warehouseCode);
    formData.set("quantity", String(formData.get("qty") ?? ""));
    const response = await fetch("/api/inventory", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      setSaving(false);
      return;
    }
    const material = (await response.json()) as Material;
    setInventory((current) => ({
      ...current,
      [warehouseCode]: [material, ...current[warehouseCode]],
    }));
    for (const code of ["K301", "K411"] as const) {
      if (code !== warehouseCode) loadedWarehouses.current.delete(code);
    }
    setSelected(material);
    setAdd(false);
    setSaving(false);
  }

  async function deleteMaterial(material: Material) {
    if (
      !isStorage ||
      !window.confirm(`Удалить Batch ${material.batch} из активного склада?`)
    )
      return;
    const warehouseCode = section;
    const response = await fetch(`/api/inventory/${material.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      return;
    }
    setInventory((current) => ({
      ...current,
      [warehouseCode]: current[warehouseCode].filter(
        (item) => item.id !== material.id,
      ),
    }));
    for (const code of ["K301", "K411"] as const) {
      if (code !== warehouseCode) loadedWarehouses.current.delete(code);
    }
    setSelected(null);
  }

  async function updateMaterial(formData: FormData) {
    if (!isStorage || !selected || !("batch" in selected)) return;
    const previous = selected;
    const warehouseCode = section;
    setSaving(true);
    setInventoryError(null);
    formData.set("warehouseCode", warehouseCode);
    formData.set("quantity", String(formData.get("qty") ?? ""));
    const response = await fetch(`/api/inventory/${previous.id}`, {
      method: "PATCH",
      body: formData,
    });
    if (!response.ok) {
      setInventoryError(await readError(response));
      setSaving(false);
      return;
    }
    const updated = (await response.json()) as Material;
    setInventory((current) => ({
      ...current,
      [warehouseCode]: current[warehouseCode].map((item) =>
        item.id === previous.id ? updated : item,
      ),
    }));
    for (const code of ["K301", "K411"] as const) {
      if (code !== warehouseCode) loadedWarehouses.current.delete(code);
    }
    setSelected(updated);
    setEditing(false);
    setSaving(false);
  }
  function closeDetails() {
    setSelected(null);
    setEditing(false);
    setMaterialImagePreview(null);
  }
  return (
    <div className={dark ? "dark" : ""}>
      <div className="app-shell">
        <aside className={`sidebar ${mobile ? "open" : ""}`}>
          <div className="brand">
            <span className="brand-copy">
              <b>Василий Гудомаров</b>
              <small>Личный складской кабинет</small>
            </span>
            <button
              className="icon-btn mobile-close"
              onClick={() => setMobile(false)}
            >
              <X />
            </button>
          </div>
          <nav>
            <p className="nav-label">ОБЗОР</p>
            <button className={`nav-item ${section === "OVERVIEW" ? "active" : ""}`} data-section="OVERVIEW" onClick={() => { setSection("OVERVIEW"); setMobile(false); }}>
              <LayoutDashboard /><span>Обзор склада</span><small>Контроль</small>
            </button>
            <p className="nav-label">СКЛАДЫ</p>
            {(["K301", "K411", "K506"] as const).map((x) => (
              <button
                className={`nav-item ${section === x ? "active" : ""}`}
                key={x}
                data-section={x}
                onClick={() => {
                  setSection(x);
                  setFilter("Все статусы");
                  setMobile(false);
                }}
              >
                {x === "K506" ? <Truck /> : <Package />}
                <span>{x}</span>
                <small>
                  {x === "K506"
                    ? "Транспорт"
                    : x === "K301"
                      ? "Материалы"
                      : "Химия"}
                </small>
              </button>
            ))}
            <p className="nav-label catalog-nav-label">ПОСТОЯННЫЕ КАТАЛОГИ</p>
            {(["K315", "K316", "SELLENO"] as const).map((x) => (
              <button
                className={`nav-item ${section === x ? "active" : ""}`}
                key={x}
                data-section={x}
                onClick={() => {
                  setSection(x);
                  setMobile(false);
                }}
              >
                <BookOpen />
                <span>{x === "SELLENO" ? "Силлено" : x}</span>
                <small>Материалы</small>
              </button>
            ))}
            <p className="nav-label catalog-nav-label">СПРАВОЧНИКИ</p>
            <button
              className={`nav-item ${section === "WAREHOUSES" ? "active" : ""}`}
              data-section="WAREHOUSES"
              onClick={() => {
                setSection("WAREHOUSES");
                setMobile(false);
              }}
            >
              <Warehouse />
              <span>Склады</span>
              <small>Контакты</small>
            </button>
            <button
              className={`nav-item ${section === "SAP_APPROVERS" ? "active" : ""}`}
              data-section="SAP_APPROVERS"
              onClick={() => {
                setSection("SAP_APPROVERS");
                setMobile(false);
              }}
            >
              <KeyRound />
              <span>SAP</span>
              <small>Approval</small>
            </button>
            <button
              className={`nav-item ${section === "COST_CENTERS" ? "active" : ""}`}
              data-section="COST_CENTERS"
              onClick={() => {
                setSection("COST_CENTERS");
                setMobile(false);
              }}
            >
              <Building2 />
              <span>Центры затрат</span>
              <small>Объекты</small>
            </button>
            <button
              className={`nav-item ${section === "CONTACTS" ? "active" : ""}`}
              data-section="CONTACTS"
              onClick={() => {
                setSection("CONTACTS");
                setMobile(false);
              }}
            >
              <ContactRound />
              <span>Контакты</span>
              <small>Почта и телефоны</small>
            </button>
            <p className="nav-label catalog-nav-label">ЛИЧНОЕ</p>
            <button
              className={`nav-item ${section === "TASKS" ? "active" : ""}`}
              data-section="TASKS"
              onClick={() => { setSection("TASKS"); setMobile(false); }}
            >
              <ClipboardList />
              <span>Мои задачи</span>
              <small>Поручения</small>
            </button>
            <button
              className={`nav-item ${section === "CRITICAL_MATERIALS" ? "active" : ""}`}
              data-section="CRITICAL_MATERIALS"
              onClick={() => { setSection("CRITICAL_MATERIALS"); setMobile(false); }}
            >
              <CircleAlert />
              <span>Критические</span>
              <small>Материалы</small>
            </button>
            <button className={`nav-item ${section === "SUPPLIES" ? "active" : ""}`} data-section="SUPPLIES" onClick={() => { setSection("SUPPLIES"); setMobile(false); }}>
              <Package /><span>Принадлежности</span><small>Остатки</small>
            </button>
          </nav>
          <div className="sidebar-foot">
            <i />
            <span>
              <b>Склад работает</b>
              <small>Все данные защищены</small>
            </span>
          </div>
        </aside>
        <main className="main" data-section={section}>
          <header>
            <button
              className="icon-btn mobile-menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <div className="breadcrumb" key={section}>
              <span className="eyebrow">СКЛАДСКОЙ КОНТРОЛЬ</span>
              <h1>
                <b>{sectionLabel}</b>
                <span aria-hidden="true">•</span>
                <strong>{heading}</strong>
              </h1>
            </div>
            <div className="header-actions">
              <span className="sync-status">
                <i /> Данные актуальны
              </span>
              <button
                className="icon-btn"
                aria-label="Переключить тему"
                onClick={() => setDark(!dark)}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                className="icon-btn notification"
                aria-label="Уведомления"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((current) => !current)}
              >
                <Bell />
                {expiryNotifications.length + taskNotifications.length > 0 && (
                  <span className="notification-count">
                    {expiryNotifications.length + taskNotifications.length > 99
                      ? "99+"
                      : expiryNotifications.length + taskNotifications.length}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="notification-popover">
                  <div className="notification-head">
                    <div>
                      <span className="eyebrow">КОНТРОЛЬ СРОКОВ</span>
                      <b>Уведомления</b>
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() => setNotificationsOpen(false)}
                      aria-label="Закрыть уведомления"
                    >
                      <X />
                    </button>
                  </div>
                  <div className="notification-summary">
                    <span>
                      <b>{expiryNotifications.length}</b> до 60 дней
                    </span>
                    <span className={urgentNotifications ? "urgent" : ""}>
                      <b>{urgentNotifications}</b> до 2 дней
                    </span>
                  </div>
                  <div className="notification-list">
                    {expiryNotifications.length ? (
                      expiryNotifications.map(({ warehouse, material }) => {
                        const days = daysLeft(material.expiry);
                        return (
                          <button
                            key={`${warehouse}-${material.id}`}
                            onClick={() => {
                              setSection(warehouse);
                              setSelected(material);
                              setNotificationsOpen(false);
                              setMobile(false);
                            }}
                          >
                            <span
                              className={`notification-marker ${days <= 2 ? "urgent" : ""}`}
                            />
                            <span>
                              <b>{material.name}</b>
                              <small>
                                {warehouse} · {material.code} · Batch{" "}
                                {material.batch}
                              </small>
                            </span>
                            <strong>
                              {days < 0
                                ? `${Math.abs(days)} дн. просрочено`
                                : days === 0
                                  ? "Сегодня"
                                  : `${days} дн.`}
                            </strong>
                          </button>
                        );
                      })
                    ) : (
                      <div className="notification-empty">
                        <Check />
                        <b>Всё под контролем</b>
                        <small>Нет партий со сроком менее 60 дней</small>
                      </div>
                    )}
                  </div>
                  {taskNotifications.length > 0 && (
                    <>
                      <div className="task-notification-heading">
                        <b>Напоминания по задачам</b>
                        <button type="button" onClick={() => {
                          fetch("/api/tasks/notifications", { method: "PATCH" }).then(() => setTaskNotifications([])).catch(() => undefined);
                        }}>Прочитать</button>
                      </div>
                      <div className="notification-list task-notification-list">
                        {taskNotifications.map((notification) => (
                          <button key={notification.id} onClick={() => {
                            setSection("TASKS");
                            setNotificationsOpen(false);
                            setMobile(false);
                          }}>
                            <span className={`notification-marker ${notification.type === "OVERDUE" ? "urgent" : ""}`} />
                            <span><b>{notification.task.title}</b><small>{notification.type === "OVERDUE" ? "Задача просрочена" : "Настало время напоминания"}</small></span>
                            <strong>{new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Oral", dateStyle: "short", timeStyle: "short" }).format(new Date(notification.createdAt))}</strong>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
              <form action={logoutAction}>
                <button
                  className="icon-btn logout-button"
                  aria-label="Выйти из кабинета"
                  title="Выйти"
                >
                  <LogOut />
                </button>
              </form>
            </div>
          </header>
          <div className="content">
            {isTasks && <Tasks />}
            {isCriticalMaterials && <CriticalMaterials />}
            {isOverview && <OperationsOverview />}
            {isSupplies && <WarehouseSupplies />}
            {isTransport && <TransportCatalog />}
            {isCostCenters && <CostCenters />}
            {isContacts && <Contacts />}
            {isWarehouseDirectory && <WarehouseDirectory />}
            {isSapApprovers && <SapApprovers />}
            {isConsumerCatalog && (
              <ConsumerCatalog
                warehouseCode={section as ConsumerWarehouseCode}
                displayName={sectionLabel}
              />
            )}
            <div
              className={`${
                isTransport || isConsumerCatalog || isCostCenters || isContacts || isWarehouseDirectory || isSapApprovers || isTasks || isCriticalMaterials || isOverview || isSupplies
                  ? "legacy-content-hidden"
                  : ""
              } ${isStorage ? "inventory-workspace" : ""}`}
            >
              <div className="page-intro">
                <div>
                  <span className="eyebrow">ОБЗОР · {section}</span>
                  <h2>{heading}</h2>
                  <p>
                    {isTransport
                      ? "Транспорт, закреплённые материалы и места хранения"
                      : "Остатки, размещение и контроль сроков годности"}
                  </p>
                </div>
                <button
                  className="secondary add-button"
                  onClick={() => {
                    setInventoryError(null);
                    setAdd(true);
                  }}
                >
                  <span className="add-button-icon">
                    <Plus />
                  </span>
                  Добавить материал
                </button>
              </div>
              {inventoryError && (
                <p className="catalog-error" role="alert">
                  {inventoryError}
                </p>
              )}
              <div className="search-row">
                <label className="search search-large">
                  <Search />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isTransport
                        ? "Поиск по транспорту, Stock Code или материалу"
                        : "Поиск по названию, коду или месту хранения"
                    }
                  />
                </label>
                {!isTransport && (
                  <>
                    <select
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      aria-label="Фильтр по статусу"
                    >
                      <option>Все статусы</option>
                      <option>Требует внимания</option>
                      <option>Срок в норме</option>
                      <option>До 60 дней</option>
                      <option>До 30 дней</option>
                      <option>Просрочено</option>
                    </select>
                    <select
                      className="sort-select"
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      aria-label="Сортировка материалов"
                    >
                      <option value="EXPIRY_ASC">Сначала ближайший срок</option>
                      <option value="EXPIRY_DESC">Сначала дальний срок</option>
                      <option value="NAME_ASC">По названию А–Я</option>
                      <option value="CODE_ASC">По Stock Code</option>
                    </select>
                  </>
                )}
              </div>
              {!isTransport && (
                <div className="expiry-filters">
                  <button
                    className={filter === "Все статусы" ? "selected" : ""}
                    onClick={() => setFilter("Все статусы")}
                  >
                    <span>Всего партий</span>
                    <strong>{inventory[inventorySection].filter((item) => !item.isCatalogOnly).length}</strong>
                  </button>
                  <button
                    className={filter === "Срок в норме" ? "selected" : ""}
                    onClick={() => setFilter("Срок в норме")}
                  >
                    <span>Срок в норме</span>
                    <strong className="green">
                      {
                        inventory[inventorySection].filter(
                          (x) => !x.isCatalogOnly && daysLeft(x.expiry) > 60,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "До 60 дней" ? "selected" : ""}
                    onClick={() => setFilter("До 60 дней")}
                  >
                    <span>Скоро истекает</span>
                    <strong className="yellow">
                      {
                        inventory[inventorySection].filter(
                          (x) =>
                            !x.isCatalogOnly && daysLeft(x.expiry) > 30 && daysLeft(x.expiry) <= 60,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "До 30 дней" ? "selected" : ""}
                    onClick={() => setFilter("До 30 дней")}
                  >
                    <span>До 30 дней</span>
                    <strong className="orange">
                      {
                        inventory[inventorySection].filter(
                          (x) =>
                            !x.isCatalogOnly && daysLeft(x.expiry) >= 0 && daysLeft(x.expiry) <= 30,
                        ).length
                      }
                    </strong>
                  </button>
                  <button
                    className={filter === "Просрочено" ? "selected" : ""}
                    onClick={() => setFilter("Просрочено")}
                  >
                    <span>Просрочено</span>
                    <strong className="red">
                      {
                        inventory[inventorySection].filter(
                          (x) => !x.isCatalogOnly && daysLeft(x.expiry) < 0,
                        ).length
                      }
                    </strong>
                  </button>
                </div>
              )}
              {!isTransport && (
                <div
                  className={`attention ${attentionCount === 0 ? "attention-clear" : ""}`}
                >
                  <div>
                    <Clock3 />
                    <span>
                      <b>
                        {attentionCount === 0
                          ? "Всё под контролем"
                          : "Требует внимания"}
                      </b>
                      <small>
                        {attentionCount === 0
                          ? "Нет просроченных или истекающих в течение 60 дней партий"
                          : `${attentionCount} партий просрочены или истекают в течение 60 дней`}
                      </small>
                    </span>
                  </div>
                  {attentionCount > 0 && (
                    <button onClick={() => setFilter("Требует внимания")}>
                      Показать позиции <ChevronDown />
                    </button>
                  )}
                </div>
              )}
              <div className="data-panel">
                <div className="panel-head">
                  <div className="panel-title">
                    <span>
                      <Package />
                    </span>
                    <div>
                      <b>
                        {isTransport
                          ? "Транспорт и запчасти"
                          : "Партии материалов"}
                      </b>
                      <small>
                        Одна строка — одна отдельная поставка (Batch)
                      </small>
                    </div>
                  </div>
                  <div className="panel-head-meta">
                    <span className="panel-documents-note">
                      <FileText /> Фото и PDF — в карточке
                    </span>
                    <span className="panel-live">
                      <i />
                      Актуальные данные
                    </span>
                  </div>
                </div>
                <div className="table-wrap">
                  {rows.length ? (
                    <table>
                      <thead>
                        <tr>
                          {isTransport ? (
                            <>
                              <th>Транспорт</th>
                              <th>Stock Code</th>
                              <th>Материал</th>
                              <th>Количество</th>
                              <th>Место хранения</th>
                              <th>Обновлено</th>
                            </>
                          ) : (
                            <>
                              <th>Описание материала</th>
                              <th>Stock Code / Batch</th>
                              <th>Место хранения</th>
                              <th>Количество</th>
                              <th>Срок годности</th>
                              <th>Осталось</th>
                              <th>Статус</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, i) =>
                          isTransport ? (
                            <tr
                              key={i}
                              onClick={() => setSelected(row as Transport)}
                            >
                              <td className="material-description-cell">
                                <b>{(row as Transport).vehicle}</b>
                                <small>
                                  {(row as Transport).plate} ·{" "}
                                  {(row as Transport).type}
                                </small>
                              </td>
                              <td>
                                <code>{(row as Transport).stockCode}</code>
                              </td>
                              <td>{(row as Transport).material}</td>
                              <td>{(row as Transport).quantity} EA</td>
                              <td>{(row as Transport).location}</td>
                              <td className="muted">
                                {(row as Transport).updated}
                              </td>
                            </tr>
                          ) : (
                            <tr
                              key={(row as Material).id}
                              className={(row as Material).isCatalogOnly ? "catalog-only-row" : undefined}
                              onClick={() => setSelected(row as Material)}
                            >
                              <td className="material-description-cell">
                                <span className="inventory-material-cell">
                                  <InventoryMaterialImage
                                    material={row as Material}
                                  />
                                  <span>
                                    <b>{(row as Material).name}</b>
                                    <small className="material-category">
                                      {(row as Material).category}
                                    </small>
                                    {(row as Material).isCritical && (
                                      <small className="critical-inline-badge">КРИТИЧЕСКИЙ</small>
                                    )}
                                    {(row as Material).descriptionEn && (
                                      <small className="material-description-en">
                                        {(row as Material).descriptionEn}
                                      </small>
                                    )}
                                  </span>
                                </span>
                              </td>
                              <td className="stock-batch-cell">
                                <span className="table-stock-code">
                                  {(row as Material).code}
                                </span>
                                <small>
                                  {(row as Material).isCatalogOnly ? "Карточка материала" : <><span>Batch</span>{(row as Material).batch}</>}
                                </small>
                              </td>
                              <td>{(row as Material).location || "—"}</td>
                              <td>
                                <b className="quantity">
                                  {(row as Material).isCatalogOnly ? "—" : <>{(row as Material).qty}{" "}<span>{(row as Material).unit}</span></>}
                                </b>
                              </td>
                              <td className="expiry-date-cell">
                                <b>{(row as Material).expiry || "—"}</b>
                              </td>
                              <td className="remaining">
                                <span
                                  className={`remaining-value ${status(daysLeft((row as Material).expiry))[1]}`}
                                >
                                  {(row as Material).isCatalogOnly ? "Без учёта остатка" : daysLeft((row as Material).expiry) < 0
                                    ? `${Math.abs(daysLeft((row as Material).expiry))} дн. просрочено`
                                    : `${daysLeft((row as Material).expiry)} дней`}
                                </span>
                              </td>
                              <td>
                                <span
                                  className={`badge ${status(daysLeft((row as Material).expiry))[1]}`}
                                >
                                  <i />
                                  {(row as Material).isCatalogOnly ? "Карточка" : (
                                    status(
                                      daysLeft((row as Material).expiry),
                                    )[0]
                                  )}
                                </span>
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <div className="inventory-empty">
                      <span>
                        <Package />
                      </span>
                      <h3>
                        {inventoryLoading
                          ? "Загружаем материалы…"
                          : inventory[inventorySection].length === 0
                            ? "Склад пока пуст"
                            : "Ничего не найдено"}
                      </h3>
                      <p>
                        {inventoryLoading
                          ? "Получаем актуальные данные"
                          : inventory[inventorySection].length === 0
                            ? "Добавьте первую поставку — она сразу появится в таблице и статистике."
                            : "Попробуйте изменить поиск или выбрать другой статус."}
                      </p>
                      {!inventoryLoading &&
                        inventory[inventorySection].length === 0 && (
                          <button
                            className="primary"
                            onClick={() => setAdd(true)}
                          >
                            <Plus />
                            Добавить первый материал
                          </button>
                        )}
                    </div>
                  )}
                </div>
                <div className="panel-foot">
                  <span>
                    Показано {rows.length} из{" "}
                    {isTransport
                      ? transport.length
                      : inventory[inventorySection].length}{" "}
                    Batch
                  </span>
                  <span>
                    <Filter /> Нажмите на строку для подробностей и удаления
                  </span>
                </div>
              </div>
            </div>
          </div>
        </main>
        {selected && (
          <div className="drawer-backdrop" onClick={closeDetails}>
            <aside className="details" onClick={(e) => e.stopPropagation()}>
              <button className="icon-btn close" onClick={closeDetails}>
                <X />
              </button>
              {"batch" in selected && editing ? (
                <form
                  className="drawer-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateMaterial(new FormData(e.currentTarget));
                  }}
                >
                  <span className="eyebrow">РЕДАКТИРОВАНИЕ ПОСТАВКИ</span>
                  <h2>Материал и партия</h2>
                  <label>
                    Название на русском
                    <input name="name" required defaultValue={selected.name} />
                  </label>
                  <label>
                    Название на английском
                    <input
                      name="descriptionEn"
                      defaultValue={selected.descriptionEn ?? ""}
                      placeholder="Необязательно"
                    />
                  </label>
                  <div className="inventory-photo-fields">
                    {[1, 2, 3].map((slot) => (
                      <label className="inventory-image-upload" key={slot}>
                        <span>
                          <ImageIcon />
                          Фото {slot} · WebP
                        </span>
                        <input
                          name={slot === 1 ? "image" : `image${slot}`}
                          type="file"
                          accept="image/webp,.webp"
                        />
                        {getMaterialImageSlots(selected)[slot - 1] && (
                          <small>Загружено. Новый файл заменит это фото.</small>
                        )}
                      </label>
                    ))}
                  </div>
                  <div className="form-row">
                    <label>
                      Stock Code
                      <input
                        name="code"
                        required
                        defaultValue={selected.code}
                      />
                    </label>
                    <label>
                      Номер партии · Batch
                      <input
                        name="batch"
                        required
                        defaultValue={selected.batch}
                      />
                    </label>
                  </div>
                  <div className="form-row">
                    <label>
                      Текущее количество
                      <input
                        name="qty"
                        required
                        min="0"
                        step="0.01"
                        type="number"
                        defaultValue={selected.qty}
                      />
                    </label>
                    <label>
                      Единица
                      <select name="unit" defaultValue={selected.unit}>
                        <option>KG</option>
                        <option>ROL</option>
                        <option>EA</option>
                        <option>M</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    Где лежит
                    <input
                      name="location"
                      required
                      defaultValue={selected.location}
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Категория
                      <input
                        name="category"
                        required
                        defaultValue={selected.category}
                      />
                    </label>
                    <label>
                      Срок годности
                      <input
                        name="expiry"
                        required
                        type="date"
                        defaultValue={selected.expiry}
                      />
                    </label>
                  </div>
                  {inventoryError && (
                    <p className="catalog-error" role="alert">
                      {inventoryError}
                    </p>
                  )}
                  <div className="drawer-form-actions">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setEditing(false)}
                    >
                      Отмена
                    </button>
                    <button type="submit" className="primary" disabled={saving}>
                      {saving ? "Сохраняем…" : "Сохранить изменения"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  {"batch" in selected && (
                    <div className="inventory-gallery">
                      <button
                        type="button"
                        className={`inventory-detail-image ${selected.hasImage ? "has-image" : ""}`}
                        onClick={() =>
                          selected.hasImage &&
                          setMaterialImagePreview(
                            getFirstMaterialImageSlot(selected),
                          )
                        }
                      >
                        <InventoryMaterialImage material={selected} />
                        <span>
                          {selected.hasImage
                            ? `${getMaterialImageSlots(selected).filter(Boolean).length} фото · открыть галерею`
                            : "Фото материала не добавлено"}
                        </span>
                      </button>
                      {getMaterialImageSlots(selected).filter(Boolean).length >
                        1 && (
                        <div className="inventory-gallery-thumbs">
                          {getMaterialImageSlots(selected).map(
                            (available, index) =>
                              available && (
                                <button
                                  type="button"
                                  key={index}
                                  onClick={() =>
                                    setMaterialImagePreview(index + 1)
                                  }
                                  aria-label={`Открыть фото ${index + 1}`}
                                >
                                  <InventoryMaterialImage
                                    material={selected}
                                    slot={index + 1}
                                  />
                                </button>
                              ),
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <span className="eyebrow">ПОДРОБНОСТИ BATCH</span>
                  <h2>
                    {"name" in selected ? selected.name : selected.vehicle}
                  </h2>
                  {"batch" in selected && selected.isCritical && (
                    <span className="critical-inline-badge detail-critical-badge">КРИТИЧЕСКИЙ МАТЕРИАЛ · МИНИМУМ {selected.criticalMinimum ?? "—"} {selected.unit}</span>
                  )}
                  {"descriptionEn" in selected && selected.descriptionEn && (
                    <p className="detail-description-en">
                      {selected.descriptionEn}
                    </p>
                  )}
                  <p className="detail-code">
                    {"code" in selected ? selected.code : selected.plate}
                  </p>
                  {"batch" in selected && (
                  <MaterialDocuments
                    materialId={selected.materialId}
                    batchId={selected.isCatalogOnly ? undefined : selected.id}
                    stockCode={selected.code}
                  />
                  )}
                  {"batch" in selected && selected.isCatalogOnly ? (
                    <div className="detail-grid material-catalog-details">
                      <div><span>Категория</span><b>{selected.category}</b></div>
                      <div><span>Склад</span><b>{section}</b></div>
                      <div><span>Остатки и сроки</span><b>Не ведутся для этой карточки</b></div>
                    </div>
                  ) : <div className="detail-grid">
                    <div className="detail-highlight">
                      <span>Текущий остаток</span>
                      <b className="detail-quantity">
                        {"qty" in selected
                          ? `${selected.qty} ${selected.unit}`
                          : `${selected.quantity} EA`}
                      </b>
                    </div>
                    <div>
                      <span>Место хранения</span>
                      <b>{selected.location}</b>
                    </div>
                    <div>
                      <span>{"batch" in selected ? "Batch" : "Категория"}</span>
                      <b>
                        {"batch" in selected ? selected.batch : selected.type}
                      </b>
                    </div>
                    <div>
                      <span>Категория</span>
                      <b>
                        {"category" in selected
                          ? selected.category
                          : selected.type}
                      </b>
                    </div>
                    <div>
                      <span>
                        {"expiry" in selected ? "Срок годности" : "Обновлено"}
                      </span>
                      <b>
                        {"expiry" in selected
                          ? selected.expiry
                          : selected.updated}
                      </b>
                    </div>
                    {"expiry" in selected && (
                      <div className="expiry-detail">
                        <span>Осталось до окончания срока</span>
                        <b
                          className={
                            daysLeft(selected.expiry) < 0 ? "critical" : ""
                          }
                        >
                          {daysLeft(selected.expiry) < 0
                            ? `Просрочено на ${Math.abs(daysLeft(selected.expiry))} дней`
                            : `${daysLeft(selected.expiry)} дней`}
                        </b>
                      </div>
                    )}
                  </div>}
                  <div className="detail-actions">
                    {"batch" in selected && !selected.isCatalogOnly && (
                      <button
                        className="edit-button"
                        onClick={() => {
                          setInventoryError(null);
                          setEditing(true);
                        }}
                      >
                        <Pencil />
                        Редактировать
                      </button>
                    )}
                    <button className="primary" onClick={closeDetails}>
                      Закрыть
                    </button>
                  </div>
                  {"batch" in selected && !selected.isCatalogOnly && (
                    <button
                      className="delete-link"
                      onClick={() => deleteMaterial(selected)}
                    >
                      Удалить этот Batch
                    </button>
                  )}
                </>
              )}
            </aside>
          </div>
        )}
        {materialImagePreview !== null &&
          selected &&
          "batch" in selected &&
          getMaterialImageSlots(selected)[materialImagePreview - 1] && (
            <div
              className="part-preview-backdrop"
              onClick={() => setMaterialImagePreview(null)}
            >
              <div
                className="part-preview"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  className="icon-btn close"
                  onClick={() => setMaterialImagePreview(null)}
                >
                  <X />
                </button>
                <img
                  src={`/api/catalog-images/${selected.materialId}?slot=${materialImagePreview}&v=${encodeURIComponent(selected.updatedAt)}`}
                  alt={selected.name}
                />
                <div>
                  <code>{selected.code}</code>
                  <b>{selected.name}</b>
                </div>
              </div>
            </div>
          )}
        {add && isStorage && (
          <div className="modal-backdrop">
            <form
              className="modal material-form inventory-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                addMaterial(new FormData(e.currentTarget));
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <span className="eyebrow">НОВАЯ ПОСТАВКА · {section}</span>
                  <h2>Добавить материал на склад</h2>
                  <p>
                    Материал — это Stock Code. Batch — отдельная поставка со
                    своим количеством и сроком.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setAdd(false)}
                >
                  <X />
                </button>
              </div>
              <label className="inventory-record-mode">
                Что добавить
                <select
                  value={addCatalogOnly ? "catalog" : "batch"}
                  onChange={(event) => setAddCatalogOnly(event.target.value === "catalog")}
                >
                  <option value="batch">Поставка с количеством и сроком</option>
                  <option value="catalog">Только карточку материала и документы</option>
                </select>
                <small>Карточка материала не создаёт остаток и не участвует в контроле сроков.</small>
              </label>
              <input type="hidden" name="catalogOnly" value={addCatalogOnly ? "true" : "false"} />
              <div className="form-section-label">
                <b>1. МАТЕРИАЛ</b>
                <span>Что именно хранится на складе</span>
              </div>
              <div className="form-row">
                <label>
                  Stock Code
                  <input name="code" required placeholder="CHE1060" />
                  <small>Постоянный код материала из SAP</small>
                </label>
                <label>
                  Категория
                  <input name="category" required placeholder="Химия" />
                  <small>Например: химия, запчасти, расходники</small>
                </label>
              </div>
              <div className="form-row inventory-description-row">
                <label>
                  Название на русском
                  <input
                    name="name"
                    required
                    placeholder="Например, альгицид"
                  />
                </label>
                <label>
                  Название на английском
                  <input
                    name="descriptionEn"
                    placeholder="Например, Algicide"
                  />
                </label>
              </div>
              {!addCatalogOnly && <>
              <div className="inventory-photo-fields">
                {[1, 2, 3].map((slot) => (
                  <label className="inventory-image-upload" key={slot}>
                    <span>
                      <ImageIcon />
                      Фото {slot} · WebP
                    </span>
                    <input
                      name={slot === 1 ? "image" : `image${slot}`}
                      type="file"
                      accept="image/webp,.webp"
                    />
                  </label>
                ))}
              </div>
              <small className="inventory-photo-hint">
                Необязательно. До трёх фото используются для всех Batch этого
                Stock Code.
              </small>
              </>}
              {addCatalogOnly && <p className="catalog-only-document-hint">После сохранения добавьте SDS, сертификат или фотографию сертификата в блоке документов.</p>}

              {!addCatalogOnly && <>
              <div className="form-section-label second">
                <b>2. ПОСТАВКА · BATCH</b>
                <span>Данные именно этой партии товара</span>
              </div>
              <div className="form-row">
                <label>
                  Номер партии · Batch
                  <input name="batch" required={!addCatalogOnly} placeholder="BATCH-2026-01" />
                  <small>У следующей поставки будет другой Batch</small>
                </label>
                <label>
                  Годен до
                  <input name="expiry" required={!addCatalogOnly} type="date" />
                  <small>Срок конкретной партии</small>
                </label>
              </div>
              <div className="form-row">
                <label>
                  Количество в этой партии
                  <input
                    name="qty"
                    required={!addCatalogOnly}
                    min="0.001"
                    step="0.001"
                    placeholder="0"
                    type="number"
                  />
                </label>
                <label>
                  Единица измерения
                  <select name="unit" defaultValue="KG">
                    <option value="KG">KG · килограмм</option>
                    <option value="ROL">ROL · рулон</option>
                    <option value="EA">EA · штука</option>
                    <option value="M">M · метр</option>
                  </select>
                </label>
              </div>
              <label>
                Где лежит
                <input name="location" required={!addCatalogOnly} placeholder="C-04 / Шкаф 02" />
              </label>
              </>}
              {inventoryError && (
                <p className="catalog-error" role="alert">
                  {inventoryError}
                </p>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setAdd(false)}
                >
                  Отмена
                </button>
                <button type="submit" className="primary" disabled={saving}>
                  {saving ? "Сохраняем…" : "Добавить материал"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
