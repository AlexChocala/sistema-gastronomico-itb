import { prisma } from '@/lib/db/prisma'
import { conPersonal, responder } from '@/lib/caja/http'
import { identificarPorPin } from '@/lib/caja/pin'
import { consultarRetiros, registrarRetiro } from '@/lib/caja/retiros'
import { puedeRegistrarRetiro, validarRetiro } from '@/lib/caja/retiros-reglas'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { leerCuerpo, leerId } from '@/lib/sucursales/sucursales-validacion'

export async function GET(request: Request) {
  return conPersonal(request, { escritura: false, permitirAdmin: true }, async personal => {
    const p = new URL(request.url).searchParams
    const datos = await consultarRetiros(prisma, personal, leerId(p.get('idCaja') ?? ''), leerId(p.get('idTurno') ?? ''))
    return responder(datos)
  })
}

export async function POST(request: Request) {
  return conPersonal(request, { escritura: true, permitirAdmin: true }, async personal => {
    if (!puedeRegistrarRetiro(personal.rol)) throw new ErrorPedido(403, 'No tenés permiso para registrar retiros de caja.')
    const datos = validarRetiro(await leerCuerpo(request))
    const responsable = await identificarPorPin(prisma, personal, datos.pin, { retiro: true })
    const resultado = await registrarRetiro(prisma, personal, responsable, datos)
    return responder(resultado, resultado.repetido ? 200 : 201)
  })
}
