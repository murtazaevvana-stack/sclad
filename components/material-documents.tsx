'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { Download, ExternalLink, FileText, Plus, Trash2, UploadCloud, X } from 'lucide-react'

type DocumentType = 'MSDS' | 'CERTIFICATE' | 'USAGE_PERMISSION' | 'REGISTRATION' | 'TECHNICAL_PASSPORT' | 'OTHER'
type MaterialDocument = { id: string; type: DocumentType; title: string; originalName: string; sizeBytes: number; scope: 'MATERIAL' | 'BATCH'; createdAt: string }

const documentsMemoryCache = new Map<string, MaterialDocument[]>()
const documentsRequests = new Map<string, Promise<MaterialDocument[]>>()

const documentTypeLabels: Record<DocumentType, string> = {
  MSDS: 'MSDS / Паспорт безопасности',
  CERTIFICATE: 'Сертификат',
  USAGE_PERMISSION: 'Разрешение на использование',
  REGISTRATION: 'Регистрация',
  TECHNICAL_PASSPORT: 'Технический паспорт',
  OTHER: 'Другой документ',
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

async function readError(response: Response) {
  const payload = await response.json().catch(() => null) as { error?: string } | null
  return payload?.error ?? 'Произошла ошибка'
}

export function MaterialDocuments({ batchId, stockCode }: { batchId: string; stockCode: string }) {
  const [documents, setDocuments] = useState<MaterialDocument[]>(documentsMemoryCache.get(batchId) ?? [])
  const [loading, setLoading] = useState(!documentsMemoryCache.has(batchId))
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const cached = documentsMemoryCache.get(batchId)
    if (cached) {
      setDocuments(cached)
      setLoading(false)
      setError(null)
      return
    }
    let active = true
    setLoading(true)
    setError(null)
    let request = documentsRequests.get(batchId)
    if (!request) {
      request = fetch(`/api/inventory/${batchId}/documents`)
        .then(async (response) => {
          if (!response.ok) throw new Error(await readError(response))
          return response.json() as Promise<MaterialDocument[]>
        })
        .then((data) => {
          documentsMemoryCache.set(batchId, data)
          documentsRequests.delete(batchId)
          return data
        })
        .catch((reason: unknown) => {
          documentsRequests.delete(batchId)
          throw reason
        })
      documentsRequests.set(batchId, request)
    }
    request
      .then((data) => { if (active) setDocuments(data) })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Не удалось загрузить документы') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [batchId])

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const response = await fetch(`/api/inventory/${batchId}/documents`, { method: 'POST', body: new FormData(event.currentTarget) })
    if (!response.ok) {
      setError(await readError(response))
      setSaving(false)
      return
    }
    const document = await response.json() as MaterialDocument
    setDocuments((current) => {
      const next = [document, ...current]
      documentsMemoryCache.clear()
      documentsMemoryCache.set(batchId, next)
      return next
    })
    formRef.current?.reset()
    setFormOpen(false)
    setSaving(false)
  }

  async function deleteDocument(document: MaterialDocument) {
    if (!window.confirm(`Удалить документ «${document.title}»?`)) return
    const response = await fetch(`/api/documents/${document.id}`, { method: 'DELETE' })
    if (!response.ok) {
      setError(await readError(response))
      return
    }
    setDocuments((current) => {
      const next = current.filter((item) => item.id !== document.id)
      documentsMemoryCache.clear()
      documentsMemoryCache.set(batchId, next)
      return next
    })
  }

  return (
    <section className="material-documents">
      <div className="documents-heading">
        <div><span className="eyebrow">ДОКУМЕНТЫ · {stockCode}</span><b>{documents.length} PDF</b></div>
        <button className="document-add" onClick={() => { setError(null); setFormOpen((current) => !current) }}>
          {formOpen ? <X /> : <Plus />}{formOpen ? 'Закрыть' : 'Добавить PDF'}
        </button>
      </div>

      {formOpen && (
        <form ref={formRef} className="document-upload" onSubmit={uploadDocument}>
          <label>Тип документа<select name="type" defaultValue="MSDS">{Object.entries(documentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Название<input name="title" placeholder="Например, MSDS CHE1060" /></label>
          <label>Привязать к<select name="scope" defaultValue="MATERIAL"><option value="MATERIAL">Stock Code — для всех Batch</option><option value="BATCH">Только к этому Batch</option></select></label>
          <label className="document-file"><UploadCloud /><span><b>Выберите PDF</b><small>До 15 MB</small></span><input name="file" type="file" accept="application/pdf,.pdf" required /></label>
          <button className="primary" type="submit" disabled={saving}>{saving ? 'Загружаем…' : 'Сохранить документ'}</button>
        </form>
      )}

      {error && <p className="catalog-error" role="alert">{error}</p>}
      {loading ? <div className="documents-empty">Загружаем документы…</div> : documents.length === 0 ? <div className="documents-empty"><FileText /><span>PDF пока не добавлены</span></div> : (
        <div className="documents-list">
          {documents.map((document) => (
            <article className="document-row" key={document.id}>
              <span className="document-icon"><FileText /></span>
              <div><b>{document.title}</b><span>{documentTypeLabels[document.type]}</span><small>{document.scope === 'MATERIAL' ? 'Для Stock Code' : 'Для этого Batch'} · {formatSize(document.sizeBytes)}</small></div>
              <div className="document-actions">
                <a href={`/api/documents/${document.id}`} target="_blank" rel="noreferrer" title="Открыть PDF"><ExternalLink /></a>
                <a href={`/api/documents/${document.id}?download=1`} title="Скачать PDF"><Download /></a>
                <button onClick={() => deleteDocument(document)} title="Удалить PDF"><Trash2 /></button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
