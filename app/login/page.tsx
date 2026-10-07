import { ShieldCheck } from 'lucide-react'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { auth } from '@/lib/auth/server'
import { LoginForm } from './login-form'

export const instant = false

type LoginPageProps = {
  searchParams: Promise<{ password?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  await connection()
  const { data: session } = await auth.getSession()
  const { password } = await searchParams

  if (session?.user) {
    redirect('/')
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-owner">
          <strong>Василий Гудомаров</strong>
        </div>
        <div className="login-heading">
          <span className="login-security"><ShieldCheck /> Защищённый доступ</span>
          <h1>Вход в кабинет</h1>
          <p>Личный доступ к складскому учёту, материалам и каталогам.</p>
        </div>
        {password === 'updated' && <p className="login-success" role="status">Пароль сохранён. Теперь войдите в кабинет.</p>}
        <LoginForm />
        <p className="login-note">Доступ разрешён только владельцу системы</p>
      </section>
    </main>
  )
}
