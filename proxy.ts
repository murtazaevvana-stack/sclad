import { auth } from '@/lib/auth/server'

export default auth.middleware({
  loginUrl: '/login',
  publicRoutes: ['/login', '/reset-password'],
})

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)'],
}
