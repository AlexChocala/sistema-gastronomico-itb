import type { Prisma } from '@prisma/client'

// Un mismo criterio para el panel y las consultas públicas del local.
function opcionVendibleEn(idSucursal: number): Prisma.ComboOpcionWhereInput {
  return {
    producto: {
      activo: true, categoria: { activa: true },
      sucursales: { some: { idSucursal, disponible: true, pausadoLocal: false } },
    },
    OR: [{ idVariacion: null }, { variacion: { disponible: true } }],
  }
}

export function grupoSinOpcionesEn(idSucursal: number): Prisma.ComboGrupoWhereInput {
  return {
    OR: [
      { idCategoria: null, opciones: { none: opcionVendibleEn(idSucursal) } },
      // Surtido (docenas): no tiene opciones cargadas, vale cualquier producto de su categoría.
      {
        idCategoria: { not: null },
        NOT: {
          categoria: {
            activa: true,
            productos: {
              some: {
                activo: true, gruposCombo: { none: {} },
                sucursales: { some: { idSucursal, disponible: true, pausadoLocal: false } },
              },
            },
          },
        },
      },
    ],
  }
}

export function productoVendibleEn(idSucursal: number): Prisma.ProductoWhereInput {
  return {
    activo: true, categoria: { activa: true },
    sucursales: { some: { idSucursal, disponible: true, pausadoLocal: false } },
    gruposCombo: { none: grupoSinOpcionesEn(idSucursal) },
  }
}

