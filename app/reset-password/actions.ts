'use server'

import { auth } from '@/lib/auth/server'
import { redirect } from 'next/navigation'

export type ResetPasswordState = {
  error: string | null
}

export async function resetPasswordAction(
  _state: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const token = String(formData.get('token') ?? '')
  const password = String(formData.get('password') ?? '')
  const confirmation = String(formData.get('confirmation') ?? '')

  if (!token) {
    return { error: 'Ссылка недействительна или устарела' }
  }

  if (password.length < 8) {
    return { error: 'Пароль должен содержать минимум 8 символов' }
  }

  if (password !== confirmation) {
    return { error: 'Пароли не совпадают' }
  }

  const result = await auth.resetPassword({ newPassword: password, token })

  if (result.error) {
    return { error: 'Не удалось установить пароль. Запросите новую ссылку.' }
  }

  redirect('/login?password=updated')
}
