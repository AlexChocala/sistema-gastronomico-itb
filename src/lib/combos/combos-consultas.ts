// Lectura de las partes de un combo desde la base. La usan la carta, Caja y el alta de
// pedidos, para que las tres ofrezcan y acepten exactamente lo mismo.

import type { Prisma } from '@prisma/client'
import { nombreOpcion, precioIncluido, type GrupoCombo } from './combos-reglas'

// Para `gruposCombo` de un Producto, mirando la disponibilidad en una sucursal.
export function gruposComboDe(idSucursal: number) {
  return {
    orderBy: [{ orden: 'asc' }, { idGrupo: 'asc' }],
    select: {
      idGrupo: true, nombre: true, cantidad: true, permiteCombinar: true, sinRecargo: true,
      // Parte "surtida": las opciones son los productos de la categoría (no combos).
      categoria: {
        select: {
          activa: true,
          productos: {
            where: { activo: true, gruposCombo: { none: {} } },
            orderBy: [{ nombre: 'asc' }, { idProducto: 'asc' }],
            select: {
              idProducto: true, nombre: true, precio: true,
              sucursales: { where: { idSucursal }, select: { disponible: true, pausadoLocal: true } },
              // La más barata es la unidad.
              variaciones: {
                where: { disponible: true },
                orderBy: [{ precioAdicional: 'asc' }, { idVariacion: 'asc' }],
                take: 1,
                select: { idVariacion: true },
              },
            },
          },
        },
      },
      opciones: {
        orderBy: { idOpcion: 'asc' },
        select: {
          idOpcion: true, idProducto: true, idVariacion: true, recargo: true, predeterminada: true,
          producto: {
            select: {
              nombre: true, activo: true, categoria: { select: { activa: true } },
              sucursales: { where: { idSucursal }, select: { disponible: true, pausadoLocal: true } },
            },
          },
          variacion: { select: { nombre: true, disponible: true } },
        },
      },
    },
  } satisfies Prisma.Producto$gruposComboArgs
}

type FilaGrupo = Prisma.ComboGrupoGetPayload<ReturnType<typeof gruposComboDe>>

// Solo las opciones que se pueden vender hoy en esa sucursal. Una parte que quede sin
// opciones deja al combo sin poder venderse (ver comboDisponible).
export function gruposVigentes(filas: FilaGrupo[] | undefined): GrupoCombo[] {
  return (filas ?? []).map((grupo) => ({
    idGrupo: grupo.idGrupo,
    nombre: grupo.nombre,
    cantidad: grupo.cantidad,
    ...(grupo.permiteCombinar ? { permiteCombinar: true } : {}),
    opciones: grupo.categoria ? opcionesDeCategoria(grupo.categoria, grupo.sinRecargo) : porUnidad(grupo.cantidad, grupo.opciones)
      .filter(({ producto, variacion }) => producto.activo && producto.categoria.activa
        && producto.sucursales[0]?.disponible && !producto.sucursales[0].pausadoLocal && (variacion === null || variacion.disponible))
      .map((opcion) => ({
        idOpcion: opcion.idOpcion,
        idProducto: opcion.idProducto,
        idVariacion: opcion.idVariacion,
        nombre: nombreOpcion(opcion.producto.nombre, opcion.variacion?.nombre ?? null),
        producto: opcion.producto.nombre,
        tamano: opcion.variacion?.nombre ?? null,
        recargo: opcion.recargo,
        predeterminada: opcion.predeterminada,
      })),
  }))
}

// Cuando se eligen varias unidades entre distintos productos (los gustos de una docena), no
// hay tamaños: de cada producto queda el más barato, que es la unidad.
function porUnidad<T extends { idProducto: number; recargo: number }>(cantidad: number, opciones: T[]) {
  const porProducto = Map.groupBy(opciones, (opcion) => opcion.idProducto)
  if (cantidad === 1 || porProducto.size === 1) return opciones
  return [...porProducto.values()].map((tamanos) => tamanos.reduce((menor, opcion) => (opcion.recargo < menor.recargo ? opcion : menor)))
}

// Estas opciones no tienen fila en ComboOpcion: su identificador se arma con el producto,
// en un rango que los ids reales no alcanzan.
export const BASE_OPCION_SURTIDA = 1_000_000_000

// Un producto más caro que ese suma la diferencia por unidad; uno más barato no descuenta.
// Se compara contra todos, para que el precio no cambie según lo que haya en cada sucursal.
export function opcionesDeCategoria(categoria: NonNullable<FilaGrupo['categoria']>, sinRecargo = false): GrupoCombo['opciones'] {
  if (!categoria.activa || categoria.productos.length === 0) return []
  const base = precioIncluido(categoria.productos.map((producto) => producto.precio))
  return categoria.productos
    .filter((producto) => producto.sucursales[0]?.disponible && !producto.sucursales[0].pausadoLocal)
    .map((producto) => ({
      idOpcion: BASE_OPCION_SURTIDA + producto.idProducto,
      idProducto: producto.idProducto,
      idVariacion: producto.variaciones[0]?.idVariacion ?? null,
      nombre: producto.nombre,
      producto: producto.nombre,
      tamano: null,
      recargo: sinRecargo ? 0 : Math.max(0, Math.round((producto.precio - base) * 100) / 100),
      predeterminada: false,
    }))
}

export function comboDisponible(grupos: GrupoCombo[]) {
  return grupos.every((grupo) => grupo.opciones.length > 0)
}
