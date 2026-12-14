// Órdenes del listado de productos. Lo usan la pantalla (Productos, Caja) y la API.

import type { Prisma, PrismaClient } from '@prisma/client'

export const ORDENES_PRODUCTOS = [
  { valor: 'carta', texto: 'Combos primero' },
  { valor: 'nombre', texto: 'Nombre (A a Z)' },
  { valor: 'recientes', texto: 'Agregados recientemente' },
  { valor: 'vendidos', texto: 'Más vendidos' },
  { valor: 'precio_menor', texto: 'Menor precio' },
  { valor: 'precio_mayor', texto: 'Mayor precio' },
] as const

export type OrdenProductos = (typeof ORDENES_PRODUCTOS)[number]['valor']

export const esOrdenProductos = (valor: string): valor is OrdenProductos =>
  ORDENES_PRODUCTOS.some((orden) => orden.valor === valor)

// "Más vendidos" mira solo lo reciente: un éxito viejo no tiene que quedar arriba para siempre.
export const DIAS_MAS_VENDIDOS = 30

const porNombre: Prisma.ProductoOrderByWithRelationInput[] = [{ nombre: 'asc' }, { idProducto: 'asc' }]

// 'vendidos' no se puede pedir ordenado a la base: se parte del orden de la carta y se
// reacomoda con las unidades vendidas.
export function ordenDeBase(orden: OrdenProductos): Prisma.ProductoOrderByWithRelationInput[] {
  if (orden === 'nombre') return porNombre
  // El ID es correlativo: el más alto es el último que se cargó.
  if (orden === 'recientes') return [{ idProducto: 'desc' }]
  if (orden === 'precio_menor') return [{ precio: 'asc' }, ...porNombre]
  if (orden === 'precio_mayor') return [{ precio: 'desc' }, ...porNombre]
  return [{ gruposCombo: { _count: 'desc' } }, ...porNombre]
}

// Unidades cobradas por producto en los últimos días. Sin sucursal, las de todas.
export async function unidadesVendidas(
  db: Pick<PrismaClient, 'detallePedido'> | Prisma.TransactionClient,
  idSucursal: number | null,
): Promise<Map<number, number>> {
  const desde = new Date(Date.now() - DIAS_MAS_VENDIDOS * 24 * 60 * 60 * 1000)
  const filas = await db.detallePedido.groupBy({
    by: ['idProducto'],
    where: {
      pedido: {
        fecha: { gte: desde },
        estadoPago: 'pagado',
        estadoPedido: { not: 'cancelado' },
        ...(idSucursal === null ? {} : { idSucursal }),
      },
    },
    _sum: { cantidad: true },
  })
  return new Map(filas.map((fila) => [fila.idProducto, fila._sum.cantidad ?? 0]))
}
