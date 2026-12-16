import assert from 'node:assert/strict'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import type { PrismaClient } from '@prisma/client'
import { cambiarContrasenaPropia, establecerContrasenaInicial, verificarContrasenaPropia } from '../src/lib/auth/cambiar-contrasena'

const datos = { actual: 'ActualSoloPrueba', nueva: 'NuevaSoloPrueba1!', confirmacion: 'NuevaSoloPrueba1!' }
async function escenario() {
  const estado = { activo: true, existe: true, pendiente: true, hash: await bcrypt.hash(datos.actual, 4), escrituras: 0, cambioConcurrente: false, falla: false,
    intentosFallidos: 0, bloqueadoHasta: null as Date | null }
  const db = { usuario: {
    findUnique: async ({ where }: { where: { idUsuario: number } }) => {
      assert.equal(where.idUsuario, 2)
      if (estado.falla) throw Error('NO DEBE SALIR AL CLIENTE')
      return estado.existe ? { activo: estado.activo, passwordHash: estado.hash, intentosFallidos: estado.intentosFallidos, bloqueadoHasta: estado.bloqueadoHasta } : null
    },
    update: async ({ where, data }: { where: { idUsuario: number }; data: { intentosFallidos?: number | { increment: number }; bloqueadoHasta?: Date | null } }) => {
      assert.equal(where.idUsuario, 2)
      if (typeof data.intentosFallidos === 'number') estado.intentosFallidos = data.intentosFallidos
      else if (data.intentosFallidos) estado.intentosFallidos += data.intentosFallidos.increment
      if ('bloqueadoHasta' in data) estado.bloqueadoHasta = data.bloqueadoHasta ?? null
      return { intentosFallidos: estado.intentosFallidos }
    },
    updateMany: async ({ where, data }: { where: { idUsuario: number; activo: boolean; passwordHash: string }; data: { passwordHash: string; debeCambiarContrasena: boolean } }) => {
      assert.equal(where.idUsuario, 2); assert.equal(where.activo, true); assert.equal(where.passwordHash, estado.hash)
      if (estado.cambioConcurrente) return { count: 0 }
      estado.escrituras++; estado.hash = data.passwordHash; estado.pendiente = data.debeCambiarContrasena
      return { count: 1 }
    },
  } } as unknown as PrismaClient
  return { estado,
    verificar: (actual: unknown = datos.actual, sesion: { user: { idUsuario: number } } | null = { user: { idUsuario: 2 } }) => verificarContrasenaPropia(db, sesion, actual),
    cambiar: (cuerpo: unknown = datos, sesion: { user: { idUsuario: number } } | null = { user: { idUsuario: 2 } }) => cambiarContrasenaPropia(db, sesion, cuerpo) }
}
test('verifica la actual, guarda hash de la nueva y resuelve cambio obligatorio sin exponer secretos', async () => {
  const e = await escenario()
  assert.deepEqual(await e.cambiar(), {})
  assert.equal(e.estado.escrituras, 1); assert.equal(e.estado.pendiente, false)
  assert.equal(await bcrypt.compare(datos.nueva, e.estado.hash), true)
  assert.equal(await bcrypt.compare(datos.actual, e.estado.hash), false)
  assert.equal(typeof (await e.cambiar()).error, 'string', 'la contraseña anterior deja de servir')
  assert.equal(e.estado.escrituras, 1)
})
test('rechaza actual incorrecta y nunca actualiza la contraseña', async () => {
  const e = await escenario()
  assert.match((await e.cambiar({ ...datos, actual: 'Incorrecta' })).error!, /actual no es correcta/)
  assert.equal(e.estado.escrituras, 0)
})
test('validación del servidor rechaza omisión, contraseñas distintas, reutilización y claves de más de 72 bytes', async () => {
  const e = await escenario()
  const invalidos = [null, [], {}, 'NuevaSoloPrueba1!', { nueva: datos.nueva, confirmacion: datos.nueva },
    { ...datos, confirmacion: 'Diferente' }, { ...datos, nueva: 'corta', confirmacion: 'corta' },
    { ...datos, nueva: datos.actual, confirmacion: datos.actual }, { ...datos, actual: 123 },
    { ...datos, nueva: 'á'.repeat(37), confirmacion: 'á'.repeat(37) },
    { ...datos, actual: 'a'.repeat(73) }, { ...datos, idUsuario: 3 }]
  for (const cuerpo of invalidos) assert.equal(typeof (await e.cambiar(cuerpo)).error, 'string')
  assert.equal(e.estado.escrituras, 0)
})
test('exige 8 caracteres, una letra, un número y un símbolo en el cambio voluntario y en el primer ingreso', async () => {
  const e = await escenario()
  const inicial = await escenarioInicial(true)
  for (const nueva of ['Corta1', 'SoloLetrasAqui', '123456789', 'Sin numero aca', 'SinSimbolo123']) {
    assert.match((await e.cambiar({ ...datos, nueva, confirmacion: nueva })).error!, /al menos 8 caracteres, una letra, un número y un símbolo/)
    assert.match((await inicial.poner({ nueva, confirmacion: nueva })).error!, /al menos 8 caracteres, una letra, un número y un símbolo/)
  }
  assert.equal(e.estado.escrituras, 0)
  assert.equal(inicial.estado.escrituras, 0)
})
test('requiere sesión válida y cuenta activa tanto en cambio voluntario como obligatorio', async () => {
  const e = await escenario()
  for (const sesion of [null, { user: { idUsuario: 0 } }, { user: { idUsuario: NaN } }]) assert.ok((await e.cambiar(datos, sesion)).error)
  e.estado.activo = false; assert.ok((await e.cambiar()).error)
  e.estado.activo = true; e.estado.existe = false; assert.ok((await e.cambiar()).error)
  assert.equal(e.estado.escrituras, 0)
})
test('el cambio voluntario no requiere intervención de un administrador ni cambio pendiente', async () => {
  const e = await escenario(); e.estado.pendiente = false
  assert.deepEqual(await e.cambiar(), {})
  assert.equal(e.estado.escrituras, 1)
})
test('no sobrescribe un restablecimiento o archivo concurrente de la cuenta', async () => {
  const e = await escenario(); e.estado.cambioConcurrente = true
  assert.match((await e.cambiar()).error!, /cambió durante/)
  assert.equal(e.estado.escrituras, 0)
})
test('los errores internos no exponen hashes ni información de base de datos', async () => {
  const e = await escenario(); e.estado.falla = true
  assert.deepEqual(await e.cambiar(), { error: 'No se pudo actualizar la contraseña. Intentá nuevamente.' })
  assert.equal(e.estado.escrituras, 0)
})

test('confirmar identidad no cambia la contraseña ni devuelve su hash', async () => {
  const e = await escenario()
  const original = e.estado.hash
  assert.deepEqual(await e.verificar(), {})
  assert.equal(e.estado.hash, original)
  assert.equal(e.estado.escrituras, 0)
  assert.equal(e.estado.pendiente, true)
})

test('la confirmación requiere sesión propia, cuenta activa y una contraseña válida', async () => {
  const e = await escenario()
  for (const actual of [null, 123, {}, [], '', 'a'.repeat(73), 'á'.repeat(37)]) assert.ok((await e.verificar(actual)).error)
  assert.ok((await e.verificar(datos.actual, null)).error)
  assert.ok((await e.verificar(datos.actual, { user: { idUsuario: 0 } })).error)
  e.estado.activo = false
  assert.ok((await e.verificar()).error)
  e.estado.activo = true; e.estado.existe = false
  assert.ok((await e.verificar()).error)
  assert.equal(e.estado.escrituras, 0)
})

test('verificar y cambiar comparten el bloqueo por cinco contraseñas incorrectas', async () => {
  const e = await escenario()
  for (let i = 0; i < 4; i++) assert.match((await e.verificar('Incorrecta')).error!, /no es correcta/)
  assert.match((await e.cambiar({ ...datos, actual: 'Incorrecta' })).error!, /Demasiados intentos/)
  assert.ok(e.estado.bloqueadoHasta && e.estado.bloqueadoHasta > new Date())
  assert.match((await e.verificar()).error!, /Demasiados intentos/)
  assert.match((await e.cambiar()).error!, /Demasiados intentos/)
  assert.equal(e.estado.escrituras, 0)
  e.estado.bloqueadoHasta = new Date(Date.now() - 1)
  assert.deepEqual(await e.verificar(), {})
  assert.equal(e.estado.bloqueadoHasta, null)
  assert.deepEqual(await e.cambiar(), {})
})

test('una contraseña restablecida después de confirmar identidad se vuelve a verificar al guardar', async () => {
  const e = await escenario()
  assert.deepEqual(await e.verificar(), {})
  e.estado.hash = await bcrypt.hash('RestablecidaPorAdmin', 4)
  assert.match((await e.cambiar()).error!, /no es correcta/)
  assert.equal(e.estado.escrituras, 0)
})

async function escenarioInicial(pendiente: boolean) {
  const estado = { hash: await bcrypt.hash('TemporalSoloPrueba', 4), pendiente, escrituras: 0 }
  const db = { usuario: {
    findUnique: async () => ({ activo: true, passwordHash: estado.hash, debeCambiarContrasena: estado.pendiente }),
    updateMany: async ({ where, data }: { where: { debeCambiarContrasena: boolean }; data: { passwordHash: string; debeCambiarContrasena: boolean } }) => {
      assert.equal(where.debeCambiarContrasena, true)
      estado.escrituras++; estado.hash = data.passwordHash; estado.pendiente = data.debeCambiarContrasena
      return { count: 1 }
    },
  } } as unknown as PrismaClient
  return { estado, poner: (cuerpo: unknown) => establecerContrasenaInicial(db, { user: { idUsuario: 2 } }, cuerpo) }
}

test('primer ingreso: guarda la nueva sin pedir la temporal y quita el cambio pendiente', async () => {
  const e = await escenarioInicial(true)
  assert.deepEqual(await e.poner({ nueva: 'PropiaSoloPrueba1!', confirmacion: 'PropiaSoloPrueba1!' }), {})
  assert.equal(e.estado.pendiente, false)
  assert.equal(await bcrypt.compare('PropiaSoloPrueba1!', e.estado.hash), true)
})

test('primer ingreso: rechaza no coincidir, igual a la temporal y campos de más', async () => {
  const e = await escenarioInicial(true)
  for (const cuerpo of [null, {}, { nueva: 'PropiaSoloPrueba1!', confirmacion: 'Otra' }, { nueva: 'corta', confirmacion: 'corta' },
    { nueva: 'TemporalSoloPrueba', confirmacion: 'TemporalSoloPrueba' }, { nueva: 'PropiaSoloPrueba1!', confirmacion: 'PropiaSoloPrueba1!', actual: 'x' }]) {
    assert.equal(typeof (await e.poner(cuerpo)).error, 'string')
  }
  assert.equal(e.estado.escrituras, 0)
})

test('sin cambio pendiente no se puede cambiar la contraseña sin la actual', async () => {
  const e = await escenarioInicial(false)
  assert.ok((await e.poner({ nueva: 'PropiaSoloPrueba1!', confirmacion: 'PropiaSoloPrueba1!' })).error)
  assert.equal(e.estado.escrituras, 0)
})

test('un fallo al verificar la cuenta no expone el error interno', async () => {
  const e = await escenario(); e.estado.falla = true
  assert.deepEqual(await e.verificar(), { error: 'No se pudo verificar la contraseña. Intentá nuevamente.' })
})
