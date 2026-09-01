import { auth } from '@/lib/auth/server'

const handlers = auth.handler()

type RouteContext = {
  params: Promise<{ path: string[] }>
}

export const { GET, PUT, DELETE, PATCH } = handlers

export async function POST(request: Request, context: RouteContext) {
  const { path } = await context.params

  if (path.includes('sign-up')) {
    return Response.json({ error: 'Registration is disabled' }, { status: 404 })
  }

  return handlers.POST(request, context)
}
