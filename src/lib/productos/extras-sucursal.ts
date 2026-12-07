// Extras agotados por sucursal (tabla SucursalExtraAgotado): una fila significa "no hay".
// Sin producto, el extra está agotado en toda la sucursal; con producto, solo en ese. No
// afecta a las otras sucursales. Extra.activo sigue siendo el apagado para todo el negocio.
// Solo servidor.

import type { PrismaClient } from '@prisma/client'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { idValido } from '@/lib/sucursales/sucursales-validacion'

// ---- Para ofrecer y vender (carta, Caja y alta de pedidos) ----

// Filtro de `extra`: activo y no agotado en toda la sucursal.
export function extraDisponibleEn(idSucursal: number) {
  return { activo: true, agotadoEn: { none: { idSucursal, idProducto: null } } }
}

// Para `extrasAgotados` de un Producto: los que le faltan solo a él en esa sucursal.
export function agotadosDelProducto(idSucursal: number) {
  return { where: { idSucursal }, select: { idExtra: true } }
}

export function sinAgotados<T extends { extra: { idExtra: number } }>(extras: T[], agotados: { idExtra: number }[] = []) {
  const faltan = new Set(agotados.map((agotado) => agotado.idExtra))
  return extras.filter(({ extra }) => !faltan.has(extra.idExtra))
}

// ---- Para marcarlos ----

export type ExtraAgotado = { idExtra: number; idProducto: number | null }

export async function listarAgotados(db: PrismaClient, idSucursal: number) {
  const [agotados, productos] = await Promise.all([
    db.sucursalExtraAgotado.findMany({ where: { idSucursal }, select: { idExtra: true, idProducto: true } }),
    // Los productos de la sucursal, para marcar uno puntual.
    db.sucursalProducto.findMany({ where: { idSucursal, disponible: true }, select: { idProducto: true } }),
  ])
  return { agotados, idProductos: productos.map((producto) => producto.idProducto) }
}

export function validarMarca(cuerpo: unknown): ExtraAgotado & { agotado: boolean } {
  const mensaje = 'Indicá el extra y si está agotado.'
  const { idExtra, idProducto = null, agotado } = (cuerpo ?? {}) as Record<string, unknown>
  if (!idValido(idExtra) || (idProducto !== null && !idValido(idProducto)) || typeof agotado !== 'boolean') {
    throw new ErrorPedido(400, mensaje)
  }
  return { idExtra, idProducto, agotado }
}

export async function marcarAgotado(db: PrismaClient, idSucursal: number, cuerpo: unknown) {
  const { idExtra, idProducto, agotado } = validarMarca(cuerpo)
  const fila = { idSucursal, idExtra, idProducto }
  if (!agotado) {
    await db.sucursalExtraAgotado.deleteMany({ where: fila })
    return
  }
  const existe = idProducto === null
    ? await db.extra.findUnique({ where: { idExtra }, select: { idExtra: true } })
    : await db.productoExtra.findUnique({ where: { idProducto_idExtra: { idProducto, idExtra } }, select: { idExtra: true } })
  if (!existe) throw new ErrorPedido(404, 'Ese extra no existe o el producto no lo admite.')
  if (await db.sucursalExtraAgotado.findFirst({ where: fila, select: { idExtraAgotado: true } })) return
  try {
    await db.sucursalExtraAgotado.create({ data: fila })
  } catch (error) {
    // Otra pestaña lo marcó al mismo tiempo (índice único): ya está como se pidió.
    if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')) throw error
  }
}
