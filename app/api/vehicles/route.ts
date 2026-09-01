import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { prisma } from '@/lib/prisma'
import { FuelType } from '@/lib/generated/prisma/enums'

const fuelTypes = new Set(Object.values(FuelType))

function optionalText(value: unknown) {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized || null
}

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

export async function GET() {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const vehicles = await prisma.vehicle.findMany({
    include: { parts: { orderBy: { createdAt: 'desc' } } },
    orderBy: { updatedAt: 'desc' },
  })

  return NextResponse.json(vehicles)
}

export async function POST(request: Request) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json() as Record<string, unknown>
  const model = optionalText(body.model)
  const plateNumber = optionalText(body.plateNumber)?.toUpperCase() ?? null
  const vinOrChassis = optionalText(body.vinOrChassis)?.toUpperCase() ?? null
  const engine = optionalText(body.engine)
  const notes = optionalText(body.notes)
  const year = body.year === '' || body.year == null ? null : Number(body.year)
  const fuelType = typeof body.fuelType === 'string' && fuelTypes.has(body.fuelType as FuelType)
    ? body.fuelType as FuelType
    : null

  if (!model) {
    return NextResponse.json({ error: 'Укажите модель автомобиля' }, { status: 400 })
  }

  if (year !== null && (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear() + 1)) {
    return NextResponse.json({ error: 'Проверьте год выпуска' }, { status: 400 })
  }

  try {
    const vehicle = await prisma.vehicle.create({
      data: { model, plateNumber, vinOrChassis, year, fuelType, engine, notes },
      include: { parts: true },
    })
    return NextResponse.json(vehicle, { status: 201 })
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return NextResponse.json({ error: 'Такой госномер или VIN уже существует' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Не удалось сохранить автомобиль' }, { status: 500 })
  }
}
