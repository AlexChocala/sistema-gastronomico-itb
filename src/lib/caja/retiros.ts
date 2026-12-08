import type { Prisma, PrismaClient } from '@prisma/client'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { obtenerModo } from '@/lib/negocio/modo'
import { efectivoCobradoEnTurno, efectivoRetiradoEnTurno, exigirTurnoAbierto } from './turnos'
import { puedeRegistrarRetiro, saldoEfectivo, validarRetiro, type DatosRetiro } from './retiros-reglas'

type Db = PrismaClient | Prisma.TransactionClient
export type PersonalRetiro = { idUsuario: number; idSucursal: number }
export type RetiroVisible = { idRetiro: number; monto: number; motivo: string; fecha: string; responsable: string }
const camposRetiro = { idRetiro: true, idTurno: true, idUsuario: true, monto: true, motivo: true, fecha: true, referencia: true, usuario: { select: { nombre: true, apellido: true } } } satisfies Prisma.RetiroCajaSelect

async function exigirPermiso(db: Db, idUsuario: number, idSucursal: number) {
  const usuario = await db.usuario.findUnique({ where: { idUsuario }, select: {
    activo: true, debeCambiarContrasena: true, idSucursal: true, sucursal: { select: { activa: true } }, rol: { select: { nombre: true } },
  } })
  const modo = await obtenerModo(db)
  if (!usuario?.activo || usuario.debeCambiarContrasena || !puedeRegistrarRetiro(usuario.rol.nombre, modo)) throw new ErrorPedido(403, 'No tenés permiso para registrar retiros de caja.')
  if (usuario.rol.nombre === 'supervisor' && (usuario.idSucursal !== idSucursal || !usuario.sucursal?.activa)) throw new ErrorPedido(403, 'Solo podés registrar retiros en tu sucursal activa.')
}

const presentar = (r: Prisma.RetiroCajaGetPayload<{ select: typeof camposRetiro }>): RetiroVisible => ({
  idRetiro: r.idRetiro, monto: r.monto, motivo: r.motivo, fecha: r.fecha.toISOString(), responsable: `${r.usuario.nombre} ${r.usuario.apellido}`,
})

export async function consultarRetiros(db: PrismaClient, personal: PersonalRetiro, idCaja: number, idTurno: number) {
  return db.$transaction(async tx => {
    await exigirPermiso(tx, personal.idUsuario, personal.idSucursal)
    const turno = await exigirTurnoAbierto(tx, personal.idSucursal, idCaja)
    if (turno.idTurno !== idTurno) throw new ErrorPedido(409, 'El turno de caja cambió. Actualizá la pantalla.')
    // La transacción usa una sola conexión: esperar cada consulta antes de enviar la siguiente.
    const retiros = await tx.retiroCaja.findMany({ where: { idTurno }, select: camposRetiro, orderBy: [{ fecha: 'desc' }, { idRetiro: 'desc' }], take: 50 })
    const totalRetirado = await efectivoRetiradoEnTurno(tx, idTurno)
    const cobrado = await efectivoCobradoEnTurno(tx, idTurno)
    return { retiros: retiros.map(presentar), totalRetirado, efectivoDisponible: saldoEfectivo(turno.montoInicial, cobrado, totalRetirado) }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function registrarRetiro(db: PrismaClient, personal: PersonalRetiro, responsable: number, entrada: DatosRetiro) {
  const datos = validarRetiro(entrada)
  return db.$transaction(async tx => {
    // Se comprueban de nuevo modo, rol y sucursal; pudieron cambiar desde que se abrió el formulario.
    await exigirPermiso(tx, personal.idUsuario, personal.idSucursal)
    await exigirPermiso(tx, responsable, personal.idSucursal)
    const existente = await tx.retiroCaja.findUnique({ where: { referencia: datos.referencia }, select: camposRetiro })
    if (existente) {
      // Un reintento de la misma operación no genera otro movimiento, incluso si el turno ya cerró.
      const turnoOriginal = await tx.turnoCaja.findFirst({ where: { idTurno: existente.idTurno, idCaja: datos.idCaja, caja: { idSucursal: personal.idSucursal } }, select: { idTurno: true } })
      if (!turnoOriginal || existente.idTurno !== datos.idTurno || existente.idUsuario !== responsable || existente.monto !== datos.monto || existente.motivo !== datos.motivo) throw new ErrorPedido(409, 'La referencia del retiro ya fue utilizada. Revisá el historial.')
      return { retiro: presentar(existente), repetido: true }
    }
    const turno = await exigirTurnoAbierto(tx, personal.idSucursal, datos.idCaja)
    if (turno.idTurno !== datos.idTurno) throw new ErrorPedido(409, 'El turno de caja cambió. Actualizá la pantalla antes de retirar.')
    const disponible = saldoEfectivo(turno.montoInicial, await efectivoCobradoEnTurno(tx, turno.idTurno), await efectivoRetiradoEnTurno(tx, turno.idTurno))
    if (datos.monto > disponible) throw new ErrorPedido(409, 'El monto supera el efectivo disponible de esta caja.')
    const retiro = await tx.retiroCaja.create({ data: { idTurno: turno.idTurno, idUsuario: responsable, monto: datos.monto, motivo: datos.motivo, referencia: datos.referencia }, select: camposRetiro })
    return { retiro: presentar(retiro), repetido: false }
  }, { isolationLevel: 'Serializable' }).catch((error: unknown) => {
    const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
    if (codigo === 'P2002') throw new ErrorPedido(409, 'Este retiro se está registrando desde otra solicitud. Revisá el historial o reintentá el mismo retiro.')
    throw error
  })
}
