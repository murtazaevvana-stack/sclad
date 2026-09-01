'use client'

import { useActionState } from 'react'
import { LockKeyhole } from 'lucide-react'
import { resetPasswordAction, type ResetPasswordState } from './actions'

const initialState: ResetPasswordState = { error: null }

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initialState)

  return (
    <form action={action} className="login-form">
      <input type="hidden" name="token" value={token} />

      <label htmlFor="password">Новый пароль</label>
      <div className="login-input">
        <LockKeyhole />
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus />
      </div>

      <label htmlFor="confirmation">Повторите пароль</label>
      <div className="login-input">
        <LockKeyhole />
        <input id="confirmation" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
      </div>

      {state.error && <p className="login-error" role="alert">{state.error}</p>}

      <button type="submit" disabled={pending}>
        {pending ? 'Сохраняем…' : 'Сохранить пароль'}
      </button>
    </form>
  )
}
