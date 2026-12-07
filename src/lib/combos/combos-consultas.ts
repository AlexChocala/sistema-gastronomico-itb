// Lectura de las partes de un combo desde la base. La usan la carta, Caja y el alta de
// pedidos, para que las tres ofrezcan y acepten exactamente lo mismo.

import type { Prisma } from '@prisma/client'
import { nombreOpcion, type GrupoCombo } from './combos-reglas'

// Para `gruposCombo` de un Producto, mirando la disponibilidad en una sucursal.
export function gruposComboDe(idSucursal: number) {
  return {
    orderBy: [{ orden: 'asc' }, { idGrupo: 'asc' }],
    select: {
      idGrupo: true, nombre: true, cantidad: true, permiteCombinar: true,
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
    opciones: grupo.opciones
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

export function comboDisponible(grupos: GrupoCombo[]) {
  return grupos.every((grupo) => grupo.opciones.length > 0)
}
