import Link from 'next/link'
import { Boxes, ShieldCheck } from 'lucide-react'
import { ResetPasswordForm } from './reset-password-form'

export const dynamic = 'force-dynamic'

type ResetPasswordPageProps = {
  searchParams: Promise<{ token?: string; error?: string }>
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { token, error } = await searchParams
  const invalid = !token || error === 'INVALID_TOKEN'

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand"><Boxes /><span>Florly Warehouse</span></div>
        <div className="login-heading">
          <span className="login-security"><ShieldCheck /> Защищённый доступ</span>
          <h1>Новый пароль</h1>
          <p>Придумайте пароль длиной не менее 8 символов.</p>
        </div>

        {invalid ? (
          <div>
            <p className="login-error">Ссылка недействительна или уже устарела.</p>
            <Link className="login-link" href="/login">Запросить новую ссылку</Link>
          </div>
        ) : (
          <ResetPasswordForm token={token} />
        )}
      </section>
    </main>
  )
}
