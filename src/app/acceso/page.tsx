// Pantalla de bienvenida de la sección de acceso: logo, eslogan y un botón que lleva
// al formulario de login.

import Link from 'next/link'
import { claseBotonAcento } from '@/components/acceso/ElementosAcceso'
import { LogoTipoMise } from '@/components/ui/LogoTipoMise'
import { ArrowRight } from '@/components/icons'
import { redirect } from 'next/navigation'
import { destinoDeMiSesion } from '@/lib/auth/acciones-cuenta'

export default async function AccesoPage() {
  const destino = await destinoDeMiSesion()
  if (destino) redirect(destino)

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3 text-center">
      <h1>
        <LogoTipoMise className="h-16 w-auto" />
      </h1>
      <p className="text-sm text-muted">Gestioná pedidos. Anticipá la demanda.</p>
      <Link href="/acceso/login" className={`mt-5 ${claseBotonAcento}`}>
        Ingresar
        <ArrowRight className="size-4" />
      </Link>
    </div>
  )
}
