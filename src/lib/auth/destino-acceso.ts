import type { PrismaClient } from '@prisma/client'
import { idValido } from '@/lib/usuarios/usuarios-validacion'

// Usa el estado actual de la cuenta: el indicador del JWT puede seguir siendo el
// del primer ingreso aunque la contraseña temporal ya se haya cambiado.
export async function destinoConSesion(db: PrismaClient, sesion: { user: { idUsuario: number } } | null) {
  if (!sesion || !idValido(sesion.user?.idUsuario)) return null
  const usuario = await db.usuario.findUnique({
    where: { idUsuario: sesion.user.idUsuario }, select: { activo: true, debeCambiarContrasena: true },
  })
  if (!usuario?.activo) return null
  return usuario.debeCambiarContrasena ? '/acceso/cambiar-contrasena' : '/dashboard'
}
