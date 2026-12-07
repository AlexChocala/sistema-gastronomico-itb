// La persona genera un PIN de caja nuevo (solo el suyo: sale de la sesión). El sistema lo elige
// al azar y lo devuelve una sola vez; después no se puede volver a ver.
import { prisma } from '@/lib/db/prisma'
import { generarPin } from '@/lib/caja/pin'
import { conPersonal, responder } from '@/lib/caja/http'

export async function POST(request: Request) {
  return conPersonal(request, { escritura: true }, async ({ idUsuario }) => {
    const pin = await generarPin(prisma, idUsuario)
    return responder({ pin })
  })
}
