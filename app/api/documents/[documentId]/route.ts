import { del, get } from '@vercel/blob'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { materialDocumentsCacheTag } from '@/lib/cached-data'
import { prisma } from '@/lib/prisma'

type RouteContext = { params: Promise<{ documentId: string }> }

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

export async function GET(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { documentId } = await params
  const document = await prisma.materialDocument.findUnique({ where: { id: documentId } })
  if (!document) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 })

  const result = await get(document.blobPath, {
    access: 'private',
    ifNoneMatch: request.headers.get('if-none-match') ?? undefined,
  })
  if (!result) return NextResponse.json({ error: 'Файл не найден' }, { status: 404 })
  if (result.statusCode === 304) {
    return new NextResponse(null, { status: 304, headers: { ETag: result.blob.etag, 'Cache-Control': 'private, no-cache' } })
  }
  if (result.statusCode !== 200 || !result.stream) {
    return NextResponse.json({ error: 'Файл не найден' }, { status: 404 })
  }

  const disposition = new URL(request.url).searchParams.get('download') === '1' ? 'attachment' : 'inline'
  return new NextResponse(result.stream, {
    headers: {
      'Content-Type': result.blob.contentType || 'application/pdf',
      'Content-Disposition': `${disposition}; filename="document.pdf"; filename*=UTF-8''${encodeURIComponent(document.originalName)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-cache',
      ETag: result.blob.etag,
    },
  })
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { documentId } = await params
  const document = await prisma.materialDocument.findUnique({ where: { id: documentId } })
  if (!document) return NextResponse.json({ error: 'Документ не найден' }, { status: 404 })

  await prisma.materialDocument.delete({ where: { id: documentId } })
  await del(document.blobPath).catch(() => undefined)
  revalidateTag(materialDocumentsCacheTag(document.materialId), { expire: 0 })
  return new NextResponse(null, { status: 204 })
}
