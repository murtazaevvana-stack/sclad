'use client'

import { useActionState, useState } from 'react'
import { LockKeyhole, Mail } from 'lucide-react'
import {
  loginAction,
  requestPasswordResetAction,
  type LoginState,
  type PasswordResetRequestState,
} from './actions'

const initialState: LoginState = { error: null }
const initialResetState: PasswordResetRequestState = { error: null, sent: false }

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState)
  const [resetMode, setResetMode] = useState(false)
  const [resetState, resetAction, resetPending] = useActionState(requestPasswordResetAction, initialResetState)

  if (resetMode) {
    return (
      <form action={resetAction} className="login-form">
        <p className="login-helper">
          Введите email владельца. Neon отправит одноразовую ссылку, по которой можно задать новый пароль.
        </p>

        <label htmlFor="reset-email">Email</label>
        <div className="login-input">
          <Mail />
          <input id="reset-email" name="email" type="email" autoComplete="email" placeholder="name@example.com" required autoFocus />
        </div>

        {resetState.error && <p className="login-error" role="alert">{resetState.error}</p>}
        {resetState.sent && <p className="login-success" role="status">Письмо отправлено. Проверьте также папку «Спам».</p>}

        {!resetState.sent && (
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
      <label htmlFor="email">Email</label>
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
