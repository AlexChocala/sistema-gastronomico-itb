import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esModo, reglasDelModo, MODOS } from '../src/lib/negocio/modos'
import { obtenerModo } from '../src/lib/negocio/modo'

const conModo = (modo: string | null) => ({
  negocio: { findUnique: async () => (modo === null ? null : { modo }) },
})

test('solo se aceptan los 3 modos', () => {
  for (const modo of MODOS) assert.equal(esModo(modo), true)
  for (const malo of ['', 'mediano', 'GRANDE', null, 3]) assert.equal(esModo(malo), false)
})

test('reglas de cada modo', () => {
  assert.deepEqual(reglasDelModo('emprendedor'), { adminCobra: true, adminUsaPin: false, unaSolaSucursal: true, maxUsuarios: 1 })
  assert.deepEqual(reglasDelModo('chico'), { adminCobra: true, adminUsaPin: true, unaSolaSucursal: true, maxUsuarios: 5 })
  assert.deepEqual(reglasDelModo('grande'), { adminCobra: false, adminUsaPin: false, unaSolaSucursal: false, maxUsuarios: null })
})

test('obtenerModo lee el modo guardado', async () => {
  assert.equal(await obtenerModo(conModo('chico')), 'chico')
})

test('sin negocio o con un valor raro, funciona como equipo grande', async () => {
  assert.equal(await obtenerModo(conModo(null)), 'grande')
  assert.equal(await obtenerModo(conModo('otro')), 'grande')
})

// Doble mínimo de la base para identificarPorPin: un negocio con `modo` y un usuario con `rol`.
async function quienCobra(modo: string, rol: string, pin: unknown) {
  const { identificarPorPin } = await import('../src/lib/caja/pin')
  const db = {
    negocio: { findUnique: async () => ({ modo }) },
    usuario: {
      findUnique: async () => ({ rol: { nombre: rol }, pinBloqueadoHasta: null }),
      findFirst: async () => null,
      update: async () => ({ pinIntentosFallidos: 1 }),
    },
  }
  return identificarPorPin(db as never, { idUsuario: 7, idSucursal: 1 }, pin)
}

test('en emprendedor el administrador cobra sin PIN', async () => {
  assert.equal(await quienCobra('emprendedor', 'admin', null), 7)
})

test('en equipo chico y grande hace falta el PIN', async () => {
  await assert.rejects(quienCobra('chico', 'admin', null), /PIN/)
  await assert.rejects(quienCobra('grande', 'empleado', null), /PIN/)
})
