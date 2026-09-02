import { del, put } from '@vercel/blob'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { getCachedBatchDocuments, materialDocumentsCacheTag } from '@/lib/cached-data'
import { MaterialDocumentType } from '@/lib/generated/prisma/enums'
import { prisma } from '@/lib/prisma'

type RouteContext = { params: Promise<{ batchId: string }> }

const maxPdfBytes = 15 * 1024 * 1024
const documentTypes = new Set<string>(Object.values(MaterialDocumentType))

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

function cleanFileName(name: string) {
  return name.replace(/[\\/]/g, '-').replace(/[^\p{L}\p{N}._ -]+/gu, '-').replace(/\s+/g, ' ').slice(0, 150)
}

export async function GET(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { batchId } = await params
  const documents = await getCachedBatchDocuments(batchId)
  if (!documents) return NextResponse.json({ error: 'Batch не найден' }, { status: 404 })
  return NextResponse.json(documents)
}

export async function POST(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { batchId } = await params
  const form = await request.formData()
  const file = form.get('file')
  const typeValue = String(form.get('type') ?? '')
  const scope = form.get('scope') === 'BATCH' ? 'BATCH' : 'MATERIAL'
  const customTitle = String(form.get('title') ?? '').trim()

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'Выберите PDF-файл' }, { status: 400 })
  }
  if (file.size > maxPdfBytes) {
    return NextResponse.json({ error: 'Размер PDF не должен превышать 15 MB' }, { status: 400 })
  }
  if (!file.name.toLowerCase().endsWith('.pdf') || file.type !== 'application/pdf') {
    return NextResponse.json({ error: 'Разрешены только PDF-файлы' }, { status: 400 })
  }
  const signature = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer())
  if (signature !== '%PDF-') {
    return NextResponse.json({ error: 'Файл не является корректным PDF' }, { status: 400 })
  }
  if (!documentTypes.has(typeValue)) {
    return NextResponse.json({ error: 'Выберите тип документа' }, { status: 400 })
  }

  const batch = await prisma.inventoryBatch.findFirst({
    where: { id: batchId, archivedAt: null },
    select: { id: true, materialId: true, material: { select: { stockCode: true } } },
  })
  if (!batch) return NextResponse.json({ error: 'Batch не найден' }, { status: 404 })

  const originalName = cleanFileName(file.name) || 'document.pdf'
  const title = (customTitle || originalName.replace(/\.pdf$/i, '')).slice(0, 180)
  const pathname = `inventory/${batch.material.stockCode}/${crypto.randomUUID()}-${originalName}`
  let blobUrl: string | null = null

  try {
    const blob = await put(pathname, file, {
      access: 'private',
      contentType: 'application/pdf',
      addRandomSuffix: false,
      cacheControlMaxAge: 60 * 60 * 24 * 30,
    })
    blobUrl = blob.url
    const document = await prisma.materialDocument.create({
      data: {
        materialId: batch.materialId,
        batchId: scope === 'BATCH' ? batch.id : null,
        type: typeValue as MaterialDocumentType,
        title,
        originalName,
        blobPath: blob.pathname,
        sizeBytes: file.size,
      },
    })

    revalidateTag(materialDocumentsCacheTag(batch.materialId), { expire: 0 })
    return NextResponse.json({
      id: document.id,
      type: document.type,
      title: document.title,
      originalName: document.originalName,
      sizeBytes: document.sizeBytes,
      scope,
      createdAt: document.createdAt.toISOString(),
    }, { status: 201 })
  } catch {
    if (blobUrl) await del(blobUrl).catch(() => undefined)
    return NextResponse.json({ error: 'Не удалось сохранить документ' }, { status: 500 })
  }
}
