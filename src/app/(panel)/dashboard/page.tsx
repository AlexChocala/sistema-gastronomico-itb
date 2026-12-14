import { getServerSession } from 'next-auth'
import { ResumenDelDia } from '@/components/dashboard/ResumenDelDia'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { obtenerReglas } from '@/lib/negocio/modo'

export default async function DashboardPage() {
  const sesion = await getServerSession(authOptions)
  // El admin abre Caja solo cuando también atiende (emprendedor y equipo chico).
  const { adminCobra } = await obtenerReglas(prisma)

  return (
    <main className="pagina" lang="es">
      <ResumenDelDia nombre={sesion?.user.name ?? 'Usuario'} puedeAbrirCaja={sesion?.user.rol !== 'admin' || adminCobra} />
    </main>
  )
}

export const metadata = { title: 'Dashboard' }
