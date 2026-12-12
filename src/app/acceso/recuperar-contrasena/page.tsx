// Página que renderiza el formulario de recupero de contraseña.

import { RecuperarContrasenaForm } from '@/components/forms/RecuperarContrasenaForm'
import { redirect } from 'next/navigation'
import { destinoDeMiSesion } from '@/lib/auth/acciones-cuenta'

export default async function ForgotPasswordPage() {
  const destino = await destinoDeMiSesion()
  if (destino) redirect(destino)

  return <RecuperarContrasenaForm />
}

export const metadata = { title: 'Recuperar contraseña' }
