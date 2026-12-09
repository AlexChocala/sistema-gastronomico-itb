// Extras agotados de la sucursal activa. La sucursal sale de la sesión, nunca del cliente:
// el supervisor solo puede marcar la suya y el administrador la que tenga elegida.

import { conPersonal, responder, type Personal } from '@/lib/caja/http'
import { prisma } from '@/lib/db/prisma'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { listarAgotados, marcarAgotado } from '@/lib/productos/extras-sucursal'
import { leerCuerpo } from '@/lib/sucursales/sucursales-validacion'

function exigirEncargado({ rol }: Personal) {
  if (rol !== 'admin' && rol !== 'supervisor') throw new ErrorPedido(403, 'No tenés permiso para marcar extras agotados.')
}

export async function GET(request: Request) {
  return conPersonal(request, { escritura: false, permitirAdmin: true }, async (personal) => {
    exigirEncargado(personal)
    return responder(await listarAgotados(prisma, personal.idSucursal))
  })
}

export async function PUT(request: Request) {
  return conPersonal(request, { escritura: true, permitirAdmin: true }, async (personal) => {
    exigirEncargado(personal)
    await marcarAgotado(prisma, personal.idSucursal, await leerCuerpo(request), personal.rol === 'admin')
    return responder(await listarAgotados(prisma, personal.idSucursal))
  })
}
