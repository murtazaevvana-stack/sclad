'use client'

import { useActionState, useState, type FormEvent } from 'react'
import { LockKeyhole, Mail } from 'lucide-react'
import { createAuthClient } from '@neon/auth/next'
import { loginAction, type LoginState } from './actions'

const initialState: LoginState = { error: null }
const authClient = createAuthClient()

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState)
  const [resetMode, setResetMode] = useState(false)
  const [resetEmail, setResetEmail] = useState('gudomarovva@gmail.com')
  const [resetPending, setResetPending] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetSent, setResetSent] = useState(false)

  async function handlePasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetError(null)

    const email = resetEmail.trim().toLowerCase()
    if (!email) {
      setResetError('Введите email владельца.')
      return
    }

    setResetPending(true)
    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (result.error) {
        setResetError('Не удалось отправить письмо. Попробуйте ещё раз позже.')
        return
      }

      setResetSent(true)
    } catch {
      setResetError('Не удалось отправить письмо. Проверьте подключение и попробуйте ещё раз.')
    } finally {
      setResetPending(false)
    }
  }

  if (resetMode) {
    return (
      <form onSubmit={handlePasswordReset} className="login-form">
        <p className="login-helper">
          Введите email владельца. Neon отправит ссылку для создания нового пароля.
        </p>

        <label htmlFor="reset-email">Email</label>
        <div className="login-input">
          <Mail />
          <input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="email"
            value={resetEmail}
            onChange={(event) => setResetEmail(event.target.value)}
            required
            autoFocus
          />
        </div>

        {resetError && <p className="login-error" role="alert">{resetError}</p>}
        {resetSent && <p className="login-success" role="status">Письмо отправлено. Проверьте также папку «Спам».</p>}

        {!resetSent && (
          <button type="submit" disabled={resetPending}>
            {resetPending ? 'Отправляем…' : 'Получить ссылку'}
          </button>
        )}
        <button className="login-text-button" type="button" onClick={() => setResetMode(false)}>
          Вернуться ко входу
        </button>
      </form>
    )
  }

  return (
    <form action={action} className="login-form">
      <label htmlFor="email">Логин</label>
      <div className="login-input">
        <Mail />
        <input id="email" name="email" type="email" autoComplete="email" placeholder="name@example.com" required autoFocus />
      </div>

      <label htmlFor="password">Пароль</label>
      <div className="login-input">
        <LockKeyhole />
        <input id="password" name="password" type="password" autoComplete="current-password" placeholder="Введите пароль" required />
      </div>

      {state.error && <p className="login-error" role="alert">{state.error}</p>}

      <button type="submit" disabled={pending}>
        {pending ? 'Проверяем…' : 'Войти в кабинет'}
      </button>
      <button className="login-text-button" type="button" onClick={() => setResetMode(true)}>
        Задать или восстановить пароль
      </button>
    </form>
  )
}
