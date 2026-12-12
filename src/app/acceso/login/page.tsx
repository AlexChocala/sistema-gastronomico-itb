// Página que renderiza el formulario de login. La lógica vive en LoginForm
// (componente de cliente) porque necesita manejar estado e interacción.

import { LoginForm } from '@/components/forms/LoginForm'
import { redirect } from 'next/navigation'
import { destinoDeMiSesion } from '@/lib/auth/acciones-cuenta'

export default async function LoginPage() {
  const destino = await destinoDeMiSesion()
  if (destino) redirect(destino)

  return <LoginForm />
}

export const metadata = { title: 'Iniciar sesión' }
