// Modo del sistema (emprendedor, equipo chico o equipo grande).
//   GET: cualquier persona con sesión, para que las pantallas sepan si piden PIN.
//   PUT: cambio de modo, solo administrador.
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { obtenerReglas } from '@/lib/negocio/modo'
import { negocioAdmin } from '../negocio-admin-api'

export async function GET() {
  const sesion = await getServerSession(authOptions)
  if (!sesion?.user?.idUsuario) return Response.json({ error: 'Iniciá sesión para continuar.' }, { status: 401 })
  const usuario = await prisma.usuario.findUnique({
    where: { idUsuario: sesion.user.idUsuario },
    select: { activo: true, rol: { select: { nombre: true } } },
  })
  if (!usuario?.activo) return Response.json({ error: 'El usuario no está habilitado.' }, { status: 403 })
  const reglas = await obtenerReglas(prisma)
  return Response.json({
    modo: reglas.modo,
    // Emprendedor: el administrador cobra sin PIN (siempre es él).
    cobraSinPin: usuario.rol.nombre === 'admin' && reglas.adminCobra && !reglas.adminUsaPin,
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(request: Request) {
  return negocioAdmin.cambiarModo(request)
}
