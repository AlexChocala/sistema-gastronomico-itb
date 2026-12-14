import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { clavePin, consultarPin, generarPin } from '../src/lib/caja/pin'
import { cifrarPin, descifrarPin } from '../src/lib/caja/pin-cifrado'
import { puedeConfigurarPin, validarPeticionPin } from '../src/lib/caja/pin-peticion'

const secreto = 'clave-ficticia-solo-de-las-pruebas-de-pin'

function escenario() {
  const usuario = { activo: true, debeCambiarContrasena: false, pinClave: null as string | null, pinCifrado: null as string | null,
    pinCambios: 0, pinCambiosDesde: null as Date | null }
  const estado = { escrituras: 0, concurrente: false, colisiones: 0 }
  const db = { usuario: {
    findUnique: async ({ where }: { where: { idUsuario: number; activo: boolean; debeCambiarContrasena: boolean } }) => {
      assert.equal(where.idUsuario, 7)
      assert.equal(where.activo, true)
      assert.equal(where.debeCambiarContrasena, false)
      return usuario.activo && !usuario.debeCambiarContrasena ? structuredClone(usuario) : null
    },
    updateMany: async ({ where, data }: { where: { activo: boolean; debeCambiarContrasena: boolean; pinCambios: number; pinCambiosDesde: Date | null }; data: Partial<typeof usuario> }) => {
      assert.equal(where.activo, true); assert.equal(where.debeCambiarContrasena, false)
      if (estado.colisiones-- > 0) throw { code: 'P2002' }
      if (estado.concurrente || !usuario.activo || usuario.debeCambiarContrasena || where.pinCambios !== usuario.pinCambios) return { count: 0 }
      Object.assign(usuario, data); estado.escrituras++
      return { count: 1 }
    },
  } } as unknown as PrismaClient
  return { db, usuario, estado }
}

test('generar guarda HMAC y copia cifrada del mismo PIN y permite consultarlo sin volver a cambiarlo', async () => {
  const e = escenario()
  const pin = await generarPin(e.db, 7, secreto)
  assert.match(pin, /^\d{4}$/)
  assert.equal(e.usuario.pinClave, clavePin(pin, secreto))
  assert.notEqual(e.usuario.pinCifrado, pin)
  assert.equal(descifrarPin(e.usuario.pinCifrado!, 7, secreto), pin)
  assert.equal((await consultarPin(e.db, 7, secreto)).pin, pin)
  assert.equal(e.usuario.pinCambios, 1)
  assert.equal(e.estado.escrituras, 1)
})

test('un PIN anterior sigue configurado y no se reemplaza al intentar consultarlo', async () => {
  const e = escenario(); e.usuario.pinClave = clavePin('0012', secreto)
  const datos = await consultarPin(e.db, 7, secreto)
  assert.equal(datos.tienePin, true)
  assert.equal(datos.pin, null)
  assert.equal(datos.requiereRegenerar, true)
  assert.equal(e.estado.escrituras, 0)
})

test('consultar no consume cambios, incluso cuando se llegó al límite de cinco', async () => {
  const e = escenario()
  e.usuario.pinClave = clavePin('0012', secreto); e.usuario.pinCifrado = cifrarPin('0012', 7, secreto)
  e.usuario.pinCambios = 5; e.usuario.pinCambiosDesde = new Date()
  assert.equal((await consultarPin(e.db, 7, secreto)).pin, '0012')
  await assert.rejects(generarPin(e.db, 7, secreto), /Ya cambiaste el PIN 5 veces/)
  assert.equal(e.estado.escrituras, 0)
})

test('no permite guardar un sexto cambio ni sobrescribir una generación concurrente', async () => {
  const e = escenario()
  for (let i = 0; i < 5; i++) await generarPin(e.db, 7, secreto)
  await assert.rejects(generarPin(e.db, 7, secreto), /5 veces/)
  assert.equal(e.estado.escrituras, 5)
  const otra = escenario(); otra.estado.concurrente = true
  await assert.rejects(generarPin(otra.db, 7, secreto), /al mismo tiempo/)
  assert.equal(otra.estado.escrituras, 0)
})

test('una colisión con el PIN de otra persona se reintenta sin consumir otro cambio', async () => {
  const e = escenario(); e.estado.colisiones = 1
  await generarPin(e.db, 7, secreto)
  assert.equal(e.usuario.pinCambios, 1)
  assert.equal(e.estado.escrituras, 1)
})

test('una cuenta archivada o con cambio de contraseña pendiente no consulta ni genera PIN', async () => {
  for (const campo of ['activo', 'debeCambiarContrasena'] as const) {
    const e = escenario(); e.usuario[campo] = campo !== 'activo'
    await assert.rejects(consultarPin(e.db, 7, secreto))
    await assert.rejects(generarPin(e.db, 7, secreto))
    assert.equal(e.estado.escrituras, 0)
  }
})

test('no muestra una copia cifrada adulterada ni un PIN que no coincide con el HMAC', async () => {
  const e = escenario(); e.usuario.pinClave = clavePin('1234', secreto)
  for (const valor of ['texto inválido', cifrarPin('9999', 7, secreto), cifrarPin('1234', 8, secreto)]) {
    e.usuario.pinCifrado = valor
    await assert.rejects(consultarPin(e.db, 7, secreto), /No se puede consultar/)
  }
})

test('solo los roles y modos que usan PIN pueden configurarlo', () => {
  for (const modo of ['emprendedor', 'chico', 'grande'] as const) {
    assert.equal(puedeConfigurarPin('admin', modo), modo !== 'emprendedor')
    assert.equal(puedeConfigurarPin('supervisor', modo), true)
    assert.equal(puedeConfigurarPin('empleado', modo), true)
    assert.equal(puedeConfigurarPin('desconocido', modo), false)
  }
})

test('consultar y cambiar requieren contraseña y no aceptan un usuario ni sucursal enviados por el cliente', () => {
  assert.deepEqual(validarPeticionPin({ accion: 'consultar', actual: 'SoloPrueba' }), { accion: 'consultar', actual: 'SoloPrueba' })
  for (const cuerpo of [null, [], {}, { accion: 'generar' }, { accion: 'consultar', actual: '' },
    { accion: 'generar', actual: 'SoloPrueba', idUsuario: 8 }, { accion: 'consultar', actual: 'SoloPrueba', idSucursal: 2 },
    { accion: 'borrar', actual: 'SoloPrueba' }, { accion: 'consultar', actual: 'á'.repeat(37) }]) assert.throws(() => validarPeticionPin(cuerpo))
})
