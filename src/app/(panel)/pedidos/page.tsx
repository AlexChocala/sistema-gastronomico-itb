import { getServerSession } from 'next-auth'
import { GestionPedidos } from '@/components/pedidos/GestionPedidos'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { obtenerReglas } from '@/lib/negocio/modo'

// La sesión la valida el layout de (panel). Supervisor y empleado operan los pedidos (el
// mostrador es quien entrega y cobra). El admin también los opera en emprendedor y equipo
// chico; en equipo grande solo los ve, para no cambiar uno por error.
export default async function PedidosPage() {
  const sesion = await getServerSession(authOptions)
  const { adminCobra, modo } = await obtenerReglas(prisma)

  return (
    <main className="pagina" lang="es">
      <GestionPedidos soloLectura={sesion?.user.rol === 'admin' && !adminCobra} sinCocina={modo === 'emprendedor'} />
    </main>
  )
}

export const metadata = { title: 'Pedidos' }
