// Lectura del modo guardado del sistema (solo servidor). Uso:
//   const modo = await obtenerModo(prisma)          // 'emprendedor' | 'chico' | 'grande'
//   const { adminCobra } = await obtenerReglas(prisma)
// Acepta también el cliente de una transacción (tx).

import { esModo, MODO_POR_DEFECTO, reglasDelModo, type ModoSistema, type ReglasModo } from './modos'

type LectorNegocio = {
  negocio: { findUnique: (args: { where: { idNegocio: number }; select: { modo: true } }) => Promise<{ modo: string } | null> }
}

export async function obtenerModo(db: LectorNegocio): Promise<ModoSistema> {
  const negocio = await db.negocio.findUnique({ where: { idNegocio: 1 }, select: { modo: true } })
  const modo = negocio?.modo
  return esModo(modo) ? modo : MODO_POR_DEFECTO
}

export async function obtenerReglas(db: LectorNegocio): Promise<ReglasModo & { modo: ModoSistema }> {
  const modo = await obtenerModo(db)
  return { modo, ...reglasDelModo(modo) }
}
