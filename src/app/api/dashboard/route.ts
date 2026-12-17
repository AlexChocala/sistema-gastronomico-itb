// Datos del Dashboard que no vienen en la lista de pedidos: el horario de hoy de la sucursal
// activa (para el gráfico) y la foto y categoría de los productos más vendidos.
//
//   GET /api/dashboard?productos=1,2,3   (personal con sesión)
//
// La sucursal sale de la sesión, nunca de lo que mande el navegador.

import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { obtenerSucursalActiva } from '@/lib/sucursales/sucursal-activa'
import { ahoraEnArgentina } from '@/lib/sucursales/horario-online'
import { rangoDelDia } from '@/lib/dashboard/ventas-por-hora'
import { urlImagenPublica } from '@/lib/storage/imagenes'

const MAX_PRODUCTOS = 10

export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions)
  if (!sesion) return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })

  const ids = (new URL(request.url).searchParams.get('productos') ?? '')
    .split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0).slice(0, MAX_PRODUCTOS)

  const { sucursal } = await obtenerSucursalActiva(sesion)
  const franjas = sucursal
    ? await prisma.horarioSucursal.findMany({
        where: { idSucursal: sucursal.idSucursal },
        select: { diaSemana: true, abreMin: true, cierraMin: true },
      })
    : []
  const productos = ids.length === 0 ? [] : await prisma.producto.findMany({
    where: { idProducto: { in: ids } },
    select: { idProducto: true, imagenPath: true, categoria: { select: { nombre: true } } },
  })

  return NextResponse.json({
    horario: rangoDelDia(franjas, ahoraEnArgentina().diaSemana),
    productos: productos.map((producto) => ({
      idProducto: producto.idProducto,
      imagenUrl: urlImagenPublica(producto.imagenPath),
      categoria: producto.categoria.nombre,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
