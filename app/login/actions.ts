'use server'

import { auth } from '@/lib/auth/server'
import { redirect } from 'next/navigation'

export type LoginState = {
  error: string | null
}

export type PasswordResetRequestState = {
  error: string | null
  sent: boolean
}

export async function loginAction(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()
  const password = String(formData.get('password') ?? '')

  if (!email || !password) {
    return { error: 'Введите email и пароль' }
  }

  const result = await auth.signIn.email({ email, password })

  if (result.error) {
    return { error: 'Неверный email или пароль' }
  }

  redirect('/')
}

export async function logoutAction() {
  await auth.signOut()
  redirect('/login')
}

export async function requestPasswordResetAction(
  _state: PasswordResetRequestState,
  formData: FormData,
): Promise<PasswordResetRequestState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase()

  if (!email) {
    return { error: 'Введите email', sent: false }
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const result = await auth.requestPasswordReset({
    email,
    redirectTo: `${appUrl}/reset-password`,
  })

  if (result.error) {
    return { error: 'Не удалось отправить письмо. Проверьте настройки Email в Neon Auth.', sent: false }
  }

  return { error: null, sent: true }
}
