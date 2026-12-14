// Resuelve la sucursal activa en el servidor y la pasa a las pantallas de pestaña aparte
// (Caja, Cocina), que no viven dentro del layout de (panel).

import type { ReactNode } from 'react'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { SucursalActivaProvider } from '@/components/sucursal/SucursalActiva'
import { authOptions } from '@/lib/auth/auth'
import { exigirSistemaListo } from '@/lib/negocio/configuracion-inicial'
import { prisma } from '@/lib/db/prisma'
import { accesoDeEsteEquipo, type TipoPantalla } from '@/lib/pantallas/acceso'
import { obtenerSucursalActiva } from '@/lib/sucursales/sucursal-activa'
import { obtenerReglas } from '@/lib/negocio/modo'

// `pantalla`: si se indica, un equipo enlazado a esa pantalla (link de acceso) entra sin sesión.
// `operativa` (Caja, Cocina, Entregas): el administrador entra solo cuando también atiende
// (emprendedor y equipo chico); en equipo grande vuelve al Dashboard, salvo en Caja
// (`adminEntra`), donde puede retirar efectivo. Las APIs lo validan igual.
export async function ProveedorSucursalServidor({ children, pantalla, operativa = false, adminEntra = false }: { children: ReactNode; pantalla?: TipoPantalla; operativa?: boolean; adminEntra?: boolean }) {
  const sesion = await getServerSession(authOptions)
  if (!sesion) {
    const acceso = pantalla ? await accesoDeEsteEquipo(prisma, [pantalla]) : null
    if (!acceso) redirect('/acceso/login')
    const sucursal = await prisma.sucursal.findUnique({ where: { idSucursal: acceso.idSucursal }, select: { idSucursal: true, nombre: true } })
    return (
      <SucursalActivaProvider valor={{ sucursal, puedeElegir: false, opciones: [] }}>
        {children}
      </SucursalActivaProvider>
    )
  }
  // Misma guardia que el layout del panel: usuario activo, contraseña cambiada y sistema configurado.
  await exigirSistemaListo(sesion)
  if (operativa && !adminEntra) {
    const usuario = await prisma.usuario.findUnique({ where: { idUsuario: sesion.user.idUsuario }, select: { rol: { select: { nombre: true } } } })
    if (usuario?.rol.nombre === 'admin' && !(await obtenerReglas(prisma)).adminCobra) redirect('/dashboard')
  }

  return (
    <SucursalActivaProvider valor={await obtenerSucursalActiva(sesion)}>
      {children}
    </SucursalActivaProvider>
  )
}
