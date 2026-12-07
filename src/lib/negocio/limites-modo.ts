// Límites de sucursales y usuarios según el modo (solo servidor). Devuelven el mensaje para
// mostrar, o null si el cambio entra; cada módulo lo lanza con su propio tipo de error.
// Tienen que correr dentro de la misma transacción que el alta, así el conteo no queda viejo.

import type { Prisma } from '@prisma/client'
import { obtenerReglas } from './modo'
import { INFO_MODOS } from './modos'

export async function excesoSucursales(tx: Prisma.TransactionClient, nuevas: number): Promise<string | null> {
  const { modo, unaSolaSucursal } = await obtenerReglas(tx)
  if (!unaSolaSucursal) return null
  const activas = await tx.sucursal.count({ where: { activa: true } })
  if (activas + nuevas <= 1) return null
  return `En modo ${INFO_MODOS[modo].titulo} se trabaja con un solo local. Para sumar sucursales, pasá a Equipo grande desde Configuración.`
}

export async function excesoUsuarios(tx: Prisma.TransactionClient, nuevos: number): Promise<string | null> {
  const { modo, maxUsuarios } = await obtenerReglas(tx)
  if (maxUsuarios === null) return null
  const activos = await tx.usuario.count({ where: { activo: true } })
  if (activos + nuevos <= maxUsuarios) return null
  if (modo === 'emprendedor') {
    return 'En modo Emprendedor trabajás solo. Para sumar personas, pasá a Equipo chico desde Configuración.'
  }
  return `En modo ${INFO_MODOS[modo].titulo} pueden usar el sistema hasta ${maxUsuarios} personas en total, contándote a vos y de cualquier rol. Para sumar más, pasá a Equipo grande desde Configuración.`
}
