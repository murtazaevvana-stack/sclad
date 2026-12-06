'use server'

import { auth } from '@/lib/auth/server'
import { redirect } from 'next/navigation'

export type LoginState = {
  error: string | null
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
