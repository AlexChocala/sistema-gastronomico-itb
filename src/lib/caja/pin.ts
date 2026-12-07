// PIN de 4 números de cada empleado: identifica quién cobra en Caja y en "Entregado y
// cobrado". Lo genera el sistema (ver generarPin). No se guarda el PIN sino su HMAC con una
// clave del servidor (Usuario.pinClave, único): dos personas no pueden tener el mismo PIN y,
// al escribirlo, se sabe de quién es.
// Solo servidor.

import { createHmac, randomInt } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { LARGO_PIN, MENSAJE_PIN, pinValido } from './pin-formato'
import { obtenerReglas } from '@/lib/negocio/modo'

// A quién se busca cuando alguien escribe un PIN: empleados y supervisores de la sucursal y,
// en equipo chico, también el administrador (que no tiene sucursal asignada).
function duenosPosibles(idSucursal: number, adminUsaPin: boolean) {
  return [
    { idSucursal, rol: { nombre: { in: ['empleado', 'supervisor'] } } },
    ...(adminUsaPin ? [{ rol: { nombre: 'admin' } }] : []),
  ]
}

export const MAX_PIN_FALLIDOS = 5
export const MINUTOS_BLOQUEO_PIN = 5
export const MAX_CAMBIOS_PIN = 5
export const MINUTOS_VENTANA_CAMBIOS = 60
const INTENTOS_PIN_LIBRE = 50

export function clavePin(pin: string) {
  const secreto = process.env.NEXTAUTH_SECRET
  if (!secreto) throw new Error('Falta NEXTAUTH_SECRET.')
  return createHmac('sha256', secreto).update(`pin:${pin}`).digest('hex')
}

export function pinAlAzar() {
  return String(randomInt(0, 10_000)).padStart(LARGO_PIN, '0')
}

// Cuántos cambios le quedan en la ventana actual. Pasada la hora, la cuenta vuelve a cero.
export function estadoCambios(cambios: number, desde: Date | null, ahora = new Date()) {
  const vencida = !desde || ahora.getTime() - desde.getTime() >= MINUTOS_VENTANA_CAMBIOS * 60_000
  const usados = vencida ? 0 : cambios
  const minutosRestantes = vencida ? 0 : Math.ceil((desde!.getTime() + MINUTOS_VENTANA_CAMBIOS * 60_000 - ahora.getTime()) / 60_000)
  return { usados, vencida, bloqueado: usados >= MAX_CAMBIOS_PIN, minutosRestantes }
}

// El sistema genera el PIN: 4 números al azar que nadie más tenga. La persona no lo elige, así
// nunca hace falta decirle que un PIN está en uso (eso revelaría el PIN de otra persona).
// Se devuelve una sola vez: la base guarda solo su HMAC y no se puede volver a ver.
export async function generarPin(db: PrismaClient, idUsuario: number): Promise<string> {
  const usuario = await db.usuario.findUnique({
    where: { idUsuario },
    select: { pinCambios: true, pinCambiosDesde: true },
  })
  if (!usuario) throw new ErrorPedido(404, 'No se encontró el usuario.')

  const estado = estadoCambios(usuario.pinCambios, usuario.pinCambiosDesde)
  if (estado.bloqueado) {
    throw new ErrorPedido(429, `Ya cambiaste el PIN ${MAX_CAMBIOS_PIN} veces. Probá de nuevo en ${estado.minutosRestantes} minutos.`)
  }

  for (let intento = 0; intento < INTENTOS_PIN_LIBRE; intento++) {
    const pin = pinAlAzar()
    // Solo se cuenta el cambio si la fila sigue como se leyó: dos pedidos a la vez no pueden
    // saltarse el límite.
    const resultado = await db.usuario.updateMany({
      where: { idUsuario, pinCambios: usuario.pinCambios, pinCambiosDesde: usuario.pinCambiosDesde },
      data: {
        pinClave: clavePin(pin),
        pinIntentosFallidos: 0,
        pinBloqueadoHasta: null,
        pinCambios: estado.usados + 1,
        pinCambiosDesde: estado.vencida ? new Date() : usuario.pinCambiosDesde,
      },
    }).catch((error: unknown) => {
      const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
      if (codigo === 'P2002') return null // Ese PIN ya lo tiene otra persona: se prueba otro.
      throw error
    })
    if (resultado === null) continue
    if (resultado.count === 0) throw new ErrorPedido(409, 'Otra operación cambió tu PIN al mismo tiempo. Intentá nuevamente.')
    return pin
  }
  throw new ErrorPedido(503, 'No se pudo generar el PIN. Intentá nuevamente.')
}

// Devuelve el idUsuario dueño del PIN. Se llama ANTES de abrir la transacción del cobro (con
// el cliente normal): un PIN equivocado tiene que quedar contado aunque el cobro no siga.
// Como no se sabe de quién era el PIN que se probó, los fallos se cuentan sobre la persona
// que tiene la sesión abierta en Caja y, pasado el límite, se bloquea unos minutos.
// Una pantalla enlazada (Entregas) no tiene sesión: ahí `idUsuario` es null y los PIN
// equivocados se cuentan por sucursal, en memoria (parcial en Vercel, como el login de emails
// inexistentes).
const fallosPorSucursal = new Map<number, { fallos: number; bloqueadoHasta: number }>()

async function identificarSinSesion(db: PrismaClient, idSucursal: number, pin: string, adminUsaPin: boolean): Promise<number> {
  const registro = fallosPorSucursal.get(idSucursal) ?? { fallos: 0, bloqueadoHasta: 0 }
  if (registro.bloqueadoHasta > Date.now()) throw new ErrorPedido(429, `Demasiados PIN incorrectos. Esperá ${MINUTOS_BLOQUEO_PIN} minutos.`)
  const dueno = await db.usuario.findFirst({
    where: { pinClave: clavePin(pin), activo: true, OR: duenosPosibles(idSucursal, adminUsaPin) },
    select: { idUsuario: true },
  })
  if (!dueno) {
    const fallos = registro.fallos + 1
    fallosPorSucursal.set(idSucursal, fallos >= MAX_PIN_FALLIDOS
      ? { fallos: 0, bloqueadoHasta: Date.now() + MINUTOS_BLOQUEO_PIN * 60 * 1000 }
      : { fallos, bloqueadoHasta: 0 })
    throw new ErrorPedido(401, 'PIN incorrecto.')
  }
  fallosPorSucursal.delete(idSucursal)
  return dueno.idUsuario
}

export async function identificarPorPin(
  db: PrismaClient,
  sesion: { idUsuario: number | null; idSucursal: number },
  pin: unknown,
): Promise<number> {
  const reglas = await obtenerReglas(db)
  // Emprendedor: el administrador trabaja solo y cobra sin PIN; el responsable es él.
  if (sesion.idUsuario !== null && reglas.adminCobra && !reglas.adminUsaPin) {
    const quien = await db.usuario.findUnique({ where: { idUsuario: sesion.idUsuario }, select: { rol: { select: { nombre: true } } } })
    if (quien?.rol.nombre === 'admin') return sesion.idUsuario
  }
  if (!pinValido(pin)) throw new ErrorPedido(400, MENSAJE_PIN)
  if (sesion.idUsuario === null) return identificarSinSesion(db, sesion.idSucursal, pin, reglas.adminUsaPin)
  const idSesion = sesion.idUsuario

  const sesionActual = await db.usuario.findUnique({ where: { idUsuario: idSesion }, select: { pinBloqueadoHasta: true } })
  if (sesionActual?.pinBloqueadoHasta && sesionActual.pinBloqueadoHasta > new Date()) {
    throw new ErrorPedido(429, `Demasiados PIN incorrectos. Esperá ${MINUTOS_BLOQUEO_PIN} minutos.`)
  }

  const dueno = await db.usuario.findFirst({
    where: {
      pinClave: clavePin(pin), activo: true, OR: duenosPosibles(sesion.idSucursal, reglas.adminUsaPin),
    },
    select: { idUsuario: true },
  })

  if (!dueno) {
    const { pinIntentosFallidos } = await db.usuario.update({
      where: { idUsuario: idSesion },
      data: { pinIntentosFallidos: { increment: 1 } },
      select: { pinIntentosFallidos: true },
    })
    if (pinIntentosFallidos >= MAX_PIN_FALLIDOS) {
      await db.usuario.update({
        where: { idUsuario: idSesion },
        data: { pinIntentosFallidos: 0, pinBloqueadoHasta: new Date(Date.now() + MINUTOS_BLOQUEO_PIN * 60 * 1000) },
      })
    }
    throw new ErrorPedido(401, 'PIN incorrecto.')
  }

  if (sesionActual) await db.usuario.update({ where: { idUsuario: idSesion }, data: { pinIntentosFallidos: 0 } })
  return dueno.idUsuario
}
