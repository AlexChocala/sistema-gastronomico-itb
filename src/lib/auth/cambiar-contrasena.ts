import type { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'
import { idValido } from '@/lib/usuarios/usuarios-validacion'
import { MAX_INTENTOS_FALLIDOS, MINUTOS_BLOQUEO } from './limite-intentos'
import { MENSAJE_CONTRASENA, contrasenaValida } from './requisitos-contrasena'

export type DatosCambioContrasena = { actual: string; nueva: string; confirmacion: string }
export type ResultadoCambioContrasena = { error?: string }
type Sesion = { user: { idUsuario: number } } | null

// Se usa al abrir la ventana y se vuelve a comprobar antes de guardar. La validación
// nunca autoriza a otro usuario ni devuelve el hash al navegador.
async function comprobarActual(db: PrismaClient, idUsuario: number, actual: string) {
  const usuario = await db.usuario.findUnique({
    where: { idUsuario },
    select: { activo: true, passwordHash: true, intentosFallidos: true, bloqueadoHasta: true },
  })
  if (!usuario?.activo) return { error: 'Tu cuenta no está disponible. Volvé a iniciar sesión.' } as const
  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
    return { error: 'Demasiados intentos. Probá de nuevo en 15 minutos.' } as const
  }
  if (!await bcrypt.compare(actual, usuario.passwordHash)) {
    const { intentosFallidos } = await db.usuario.update({
      where: { idUsuario }, data: { intentosFallidos: { increment: 1 } }, select: { intentosFallidos: true },
    })
    if (intentosFallidos >= MAX_INTENTOS_FALLIDOS) {
      await db.usuario.update({ where: { idUsuario }, data: {
        intentosFallidos: 0, bloqueadoHasta: new Date(Date.now() + MINUTOS_BLOQUEO * 60 * 1000),
      } })
      return { error: 'Demasiados intentos. Probá de nuevo en 15 minutos.' } as const
    }
    return { error: 'La contraseña actual no es correcta.' } as const
  }
  if (usuario.intentosFallidos > 0 || usuario.bloqueadoHasta) {
    await db.usuario.update({ where: { idUsuario }, data: { intentosFallidos: 0, bloqueadoHasta: null } })
  }
  return { usuario } as const
}

export async function verificarContrasenaPropia(db: PrismaClient, sesion: Sesion, actual: unknown): Promise<ResultadoCambioContrasena> {
  if (!sesion || !idValido(sesion.user?.idUsuario)) return { error: 'Iniciá sesión para continuar.' }
  if (typeof actual !== 'string' || !actual || Buffer.byteLength(actual, 'utf8') > 72) {
    return { error: 'Ingresá tu contraseña actual (máximo 72 bytes).' }
  }
  try {
    const resultado = await comprobarActual(db, sesion.user.idUsuario, actual)
    return resultado.error ? { error: resultado.error } : {}
  } catch {
    return { error: 'No se pudo verificar la contraseña. Intentá nuevamente.' }
  }
}

// Primer ingreso: la persona acaba de entrar con la contraseña temporal, así que no se la
// vuelve a pedir. Solo vale mientras la cuenta tenga el cambio pendiente; después, cambiarla
// exige la actual (cambiarContrasenaPropia).
export async function establecerContrasenaInicial(
  db: PrismaClient, sesion: Sesion, datos: unknown,
): Promise<ResultadoCambioContrasena> {
  if (!sesion || !idValido(sesion.user?.idUsuario)) return { error: 'Iniciá sesión para cambiar tu contraseña.' }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return { error: 'Completá los dos campos de contraseña.' }
  const campos = datos as Record<string, unknown>
  if (Object.keys(campos).some(campo => !['nueva', 'confirmacion'].includes(campo))) {
    return { error: 'Los datos del cambio de contraseña no son válidos.' }
  }
  const { nueva, confirmacion } = campos
  if (typeof nueva !== 'string' || !contrasenaValida(nueva) || Buffer.byteLength(nueva, 'utf8') > 72) {
    return { error: `${MENSAJE_CONTRASENA} Máximo 72 bytes.` }
  }
  if (nueva !== confirmacion) return { error: 'Las contraseñas nuevas no coinciden.' }

  try {
    const usuario = await db.usuario.findUnique({
      where: { idUsuario: sesion.user.idUsuario },
      select: { activo: true, passwordHash: true, debeCambiarContrasena: true },
    })
    if (!usuario?.activo) return { error: 'Tu cuenta no está disponible. Volvé a iniciar sesión.' }
    if (!usuario.debeCambiarContrasena) return { error: 'Para cambiar tu contraseña, ingresá la actual desde tu perfil.' }
    if (await bcrypt.compare(nueva, usuario.passwordHash)) return { error: 'Elegí una contraseña diferente de la temporal.' }
    const passwordHash = await bcrypt.hash(nueva, 10)
    const actualizado = await db.usuario.updateMany({
      where: { idUsuario: sesion.user.idUsuario, activo: true, passwordHash: usuario.passwordHash, debeCambiarContrasena: true },
      data: { passwordHash, debeCambiarContrasena: false },
    })
    if (actualizado.count !== 1) return { error: 'Tu cuenta cambió durante la operación. Volvé a iniciar sesión e intentá nuevamente.' }
    return {}
  } catch {
    return { error: 'No se pudo actualizar la contraseña. Intentá nuevamente.' }
  }
}

// La cuenta siempre sale de la sesión, nunca de un identificador del formulario.
export async function cambiarContrasenaPropia(
  db: PrismaClient, sesion: Sesion, datos: unknown,
): Promise<ResultadoCambioContrasena> {
  if (!sesion || !idValido(sesion.user?.idUsuario)) return { error: 'Iniciá sesión para cambiar tu contraseña.' }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return { error: 'Completá los tres campos de contraseña.' }
  const campos = datos as Record<string, unknown>
  if (Object.keys(campos).some(campo => !['actual', 'nueva', 'confirmacion'].includes(campo))) {
    return { error: 'Los datos del cambio de contraseña no son válidos.' }
  }
  const { actual, nueva, confirmacion } = campos
  if (typeof actual !== 'string' || !actual || Buffer.byteLength(actual, 'utf8') > 72) {
    return { error: 'Ingresá tu contraseña actual (máximo 72 bytes).' }
  }
  if (typeof nueva !== 'string' || !contrasenaValida(nueva) || Buffer.byteLength(nueva, 'utf8') > 72) {
    return { error: `${MENSAJE_CONTRASENA} Máximo 72 bytes.` }
  }
  if (nueva !== confirmacion) return { error: 'Las contraseñas nuevas no coinciden.' }
  if (actual === nueva) return { error: 'Elegí una contraseña diferente de la actual.' }

  try {
    const resultado = await comprobarActual(db, sesion.user.idUsuario, actual)
    if (resultado.error) return { error: resultado.error }
    const usuario = resultado.usuario!
    const passwordHash = await bcrypt.hash(nueva, 10)
    // Si otro proceso la restableció o archivó la cuenta mientras verificábamos,
    // no sobrescribimos ese cambio con una contraseña anterior.
    const actualizado = await db.usuario.updateMany({
      where: { idUsuario: sesion.user.idUsuario, activo: true, passwordHash: usuario.passwordHash },
      data: { passwordHash, debeCambiarContrasena: false },
    })
    if (actualizado.count !== 1) return { error: 'Tu cuenta cambió durante la operación. Volvé a iniciar sesión e intentá nuevamente.' }
    return {}
  } catch {
    return { error: 'No se pudo actualizar la contraseña. Intentá nuevamente.' }
  }
}
