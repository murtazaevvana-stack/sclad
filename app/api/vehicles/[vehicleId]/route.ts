import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { prisma } from '@/lib/prisma'

type RouteContext = { params: Promise<{ vehicleId: string }> }

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { vehicleId } = await params
  const deleted = await prisma.vehicle.deleteMany({ where: { id: vehicleId } })

  if (deleted.count === 0) {
    return NextResponse.json({ error: 'Автомобиль не найден' }, { status: 404 })
  }

  return new NextResponse(null, { status: 204 })
}
