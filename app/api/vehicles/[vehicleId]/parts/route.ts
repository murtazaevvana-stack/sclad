import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { prisma } from '@/lib/prisma'

type RouteContext = { params: Promise<{ vehicleId: string }> }

function requiredText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

export async function POST(request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { vehicleId } = await params
  const body = await request.json() as Record<string, unknown>
  const stockCode = requiredText(body.stockCode).toUpperCase()
  const descriptionRu = requiredText(body.descriptionRu)
  const descriptionEn = requiredText(body.descriptionEn) || null

  if (!stockCode || !descriptionRu) {
    return NextResponse.json({ error: 'Заполните Stock Code и описание на русском' }, { status: 400 })
  }

  const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true } })
  if (!vehicle) {
    return NextResponse.json({ error: 'Автомобиль не найден' }, { status: 404 })
  }

  try {
    const part = await prisma.vehiclePart.create({
      data: { vehicleId, stockCode, descriptionRu, descriptionEn },
    })
    return NextResponse.json(part, { status: 201 })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return NextResponse.json({ error: 'Этот Stock Code уже добавлен для данной машины' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Не удалось сохранить запчасть' }, { status: 500 })
  }
}
