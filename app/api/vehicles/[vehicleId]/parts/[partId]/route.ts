import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth/server'
import { prisma } from '@/lib/prisma'

type RouteContext = { params: Promise<{ vehicleId: string; partId: string }> }

async function isAuthorized() {
  const { data: session } = await auth.getSession()
  return Boolean(session?.user)
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { vehicleId, partId } = await params
  const deleted = await prisma.vehiclePart.deleteMany({ where: { id: partId, vehicleId } })

  if (deleted.count === 0) {
    return NextResponse.json({ error: 'Запчасть не найдена' }, { status: 404 })
  }

  return new NextResponse(null, { status: 204 })
}
