// Extras agotados por sucursal (tabla SucursalExtraAgotado): una fila significa "no hay".
// Sin producto, el extra está agotado en toda la sucursal; con producto, solo en ese. No
// afecta a las otras sucursales. Extra.activo sigue siendo el apagado para todo el negocio.
// Solo servidor.

import type { Prisma, PrismaClient } from '@prisma/client'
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

// La pausa local no elimina la asignación: también se puede preparar la disponibilidad
// de los extras antes de volver a habilitar el producto.
export function productoParaExtrasEn(idSucursal: number): Prisma.ProductoWhereInput {
  return {
    activo: true, categoria: { activa: true },
    sucursales: { some: { idSucursal, disponible: true } },
  }
}

async function exigirSucursalActiva(db: Prisma.TransactionClient, idSucursal: number) {
  const sucursal = await db.sucursal.findUnique({ where: { idSucursal }, select: { activa: true } })
  if (!sucursal?.activa) throw new ErrorPedido(403, 'La sucursal no está habilitada.')
}

export async function listarAgotados(db: PrismaClient, idSucursal: number) {
  await exigirSucursalActiva(db, idSucursal)
  const [agotados, productos] = await Promise.all([
    db.sucursalExtraAgotado.findMany({ where: { idSucursal }, select: { idExtra: true, idProducto: true } }),
    // Los productos de la sucursal, para marcar uno puntual.
    db.sucursalProducto.findMany({ where: { idSucursal, disponible: true, producto: { activo: true, categoria: { activa: true } } }, select: { idProducto: true } }),
  ])
  return { agotados, idProductos: productos.map((producto) => producto.idProducto) }
}

export function validarMarca(cuerpo: unknown): ExtraAgotado & { agotado: boolean } {
  const mensaje = 'Indicá el extra y si está agotado.'
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)
    || Object.keys(cuerpo).some(campo => !['idExtra', 'idProducto', 'agotado'].includes(campo))) {
    throw new ErrorPedido(400, mensaje)
  }
  const { idExtra, idProducto = null, agotado } = cuerpo as Record<string, unknown>
  if (!idValido(idExtra) || (idProducto !== null && !idValido(idProducto)) || typeof agotado !== 'boolean') {
    throw new ErrorPedido(400, mensaje)
  }
  return { idExtra, idProducto, agotado }
}

export async function marcarAgotado(db: PrismaClient, idSucursal: number, cuerpo: unknown, permitirSinAsignacion = false) {
  const { idExtra, idProducto, agotado } = validarMarca(cuerpo)
  const fila = { idSucursal, idExtra, idProducto }
  try {
    await db.$transaction(async (tx) => {
      await exigirSucursalActiva(tx, idSucursal)
      const existe = await tx.extra.findFirst({
        where: {
          idExtra, activo: true, categoria: { activa: true },
          // El admin puede preparar un agotado general aunque todavía no haya asignado
          // productos al local. El supervisor siempre necesita una asignación vigente.
          ...(!permitirSinAsignacion || idProducto !== null ? { productos: { some: {
            ...(idProducto === null ? {} : { idProducto }),
            producto: productoParaExtrasEn(idSucursal),
          } } } : {}),
        },
        select: { idExtra: true },
      })
      if (!existe) throw new ErrorPedido(404, 'Ese extra no está disponible para los productos de esta sucursal.')
      // Se controla el alcance tanto al agotar como al volver a ofrecer el extra.
      if (!agotado) {
        await tx.sucursalExtraAgotado.deleteMany({ where: fila })
        return
      }
      if (await tx.sucursalExtraAgotado.findFirst({ where: fila, select: { idExtraAgotado: true } })) return
      await tx.sucursalExtraAgotado.create({ data: fila })
    }, { isolationLevel: 'Serializable' })
  } catch (error) {
    // Otra pestaña lo marcó al mismo tiempo (índice único): ya está como se pidió.
    if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')) throw error
  }
}
