// Consulta y generación del PIN propio: requiere sesión y contraseña actual en cada solicitud.
import { prisma } from '@/lib/db/prisma'
import { consultarPin, generarPin } from '@/lib/caja/pin'
import { conPersonal, responder } from '@/lib/caja/http'
import { verificarContrasenaPropia } from '@/lib/auth/cambiar-contrasena'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { leerCuerpo } from '@/lib/sucursales/sucursales-validacion'
import { obtenerReglas } from '@/lib/negocio/modo'
import { puedeConfigurarPin, validarPeticionPin } from '@/lib/caja/pin-peticion'

export async function POST(request: Request) {
  return conPersonal(request, { escritura: true, permitirAdmin: true }, async ({ idUsuario, rol }) => {
    if (!puedeConfigurarPin(rol, (await obtenerReglas(prisma)).modo)) {
      throw new ErrorPedido(403, 'Tu cuenta no utiliza PIN en este modo.')
    }
    const { accion, actual } = validarPeticionPin(await leerCuerpo(request))
    const verificacion = await verificarContrasenaPropia(prisma, { user: { idUsuario } }, actual)
    if (verificacion.error) throw new ErrorPedido(401, verificacion.error)
    if (accion === 'generar') await generarPin(prisma, idUsuario)
    return responder(await consultarPin(prisma, idUsuario))
  })
}
