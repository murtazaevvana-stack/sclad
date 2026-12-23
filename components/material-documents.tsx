"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Download, ExternalLink, FileImage, FileText, Plus, Trash2, UploadCloud, X } from "lucide-react";

type DocumentType = "MSDS" | "CERTIFICATE" | "USAGE_PERMISSION" | "REGISTRATION" | "TECHNICAL_PASSPORT" | "OTHER";
type MaterialDocument = { id: string; type: DocumentType; title: string; originalName: string; contentType: string; sizeBytes: number; scope: "MATERIAL" | "BATCH"; createdAt: string };
const cache = new Map<string, MaterialDocument[]>();
const requests = new Map<string, Promise<MaterialDocument[]>>();
const labels: Record<DocumentType, string> = {
  MSDS: "SDS / паспорт безопасности",
  CERTIFICATE: "Сертификат",
  USAGE_PERMISSION: "Разрешение на использование",
  REGISTRATION: "Регистрация",
  TECHNICAL_PASSPORT: "Технический паспорт",
  OTHER: "Другой документ",
};

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function errorText(response: Response) {
  const body = await response.json().catch(() => null) as { error?: string } | null;
  return body?.error ?? "Не удалось выполнить запрос";
}

export function MaterialDocuments({ materialId, batchId, stockCode }: { materialId: string; batchId?: string; stockCode: string }) {
  const cacheKey = `${materialId}:${batchId ?? "material"}`;
  const [documents, setDocuments] = useState<MaterialDocument[]>(cache.get(cacheKey) ?? []);
  const [loading, setLoading] = useState(!cache.has(cacheKey));
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const cached = cache.get(cacheKey);
    if (cached) { setDocuments(cached); setLoading(false); return; }
    let active = true;
    let request = requests.get(cacheKey);
    if (!request) {
      const query = batchId ? `?batchId=${encodeURIComponent(batchId)}` : "";
      request = fetch(`/api/materials/${materialId}/documents${query}`)
        .then(async (response) => {
          if (!response.ok) throw new Error(await errorText(response));
          return response.json() as Promise<MaterialDocument[]>;
        })
        .then((data) => { cache.set(cacheKey, data); requests.delete(cacheKey); return data; })
        .catch((reason: unknown) => { requests.delete(cacheKey); throw reason; });
      requests.set(cacheKey, request);
    }
    setLoading(true);
    request.then((data) => { if (active) setDocuments(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить документы"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [batchId, cacheKey, materialId]);

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(null);
    const form = new FormData(event.currentTarget);
    if (batchId) form.set("batchId", batchId);
    const response = await fetch(`/api/materials/${materialId}/documents`, { method: "POST", body: form });
    if (!response.ok) { setError(await errorText(response)); setSaving(false); return; }
    const document = await response.json() as MaterialDocument;
    const next = [document, ...documents];
    cache.clear(); cache.set(cacheKey, next); setDocuments(next);
    formRef.current?.reset(); setFormOpen(false); setSaving(false);
  }

  async function deleteDocument(document: MaterialDocument) {
    if (!window.confirm(`Удалить документ «${document.title}»?`)) return;
    const response = await fetch(`/api/documents/${document.id}`, { method: "DELETE" });
    if (!response.ok) { setError(await errorText(response)); return; }
    const next = documents.filter((item) => item.id !== document.id);
    cache.clear(); cache.set(cacheKey, next); setDocuments(next);
  }

  return (
    <section className="material-documents">
      <div className="documents-heading">
        <div><span className="eyebrow">ДОКУМЕНТЫ · {stockCode}</span><b>{documents.length} файлов</b></div>
        <button className="document-add" type="button" onClick={() => { setError(null); setFormOpen((value) => !value); }}>
          {formOpen ? <X /> : <Plus />}{formOpen ? "Закрыть" : "Добавить файл"}
        </button>
      </div>
      {formOpen && <form ref={formRef} className="document-upload" onSubmit={uploadDocument}>
        <label>Тип документа<select name="type" defaultValue="MSDS">{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Название<input name="title" placeholder="Например, SDS CHE1060" /></label>
        {batchId && <label>Привязать к<select name="scope" defaultValue="MATERIAL"><option value="MATERIAL">Материал · доступно для всех партий</option><option value="BATCH">Только к этой партии</option></select></label>}
        <label className="document-file"><UploadCloud /><span><b>Выберите PDF или фото</b><small>PDF, JPG, PNG, WebP · до 15 MB</small></span><input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp" required /></label>
        <button className="primary" type="submit" disabled={saving}>{saving ? "Загружаем…" : "Сохранить файл"}</button>
      </form>}
      {error && <p className="catalog-error" role="alert">{error}</p>}
      {loading ? <div className="documents-empty">Загружаем документы…</div> : documents.length === 0 ? <div className="documents-empty"><FileText /><span>Документы пока не добавлены</span></div> : <div className="documents-list">
        {documents.map((document) => {
          const image = document.contentType.startsWith("image/");
          const url = `/api/documents/${document.id}`;
          return <article className="document-row" key={document.id}>
            <span className="document-icon">{image ? <FileImage /> : <FileText />}</span>
            <div><b>{document.title}</b><span>{labels[document.type]}</span><small>{document.scope === "MATERIAL" ? "Для материала" : "Для этой партии"} · {formatSize(document.sizeBytes)}</small></div>
            <div className="document-actions">
              <a href={url} target="_blank" rel="noreferrer" title={image ? "Открыть фото" : "Открыть PDF"}><ExternalLink /></a>
              <a href={`${url}?download=1`} title="Скачать файл"><Download /></a>
              <button type="button" onClick={() => deleteDocument(document)} title="Удалить файл"><Trash2 /></button>
            </div>
          </article>;
        })}
      </div>}
    </section>
  );
}
