import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { destinoConSesion } from '../src/lib/auth/destino-acceso'

function base(cuenta: { activo: boolean; debeCambiarContrasena: boolean } | null) {
  return { usuario: { findUnique: async ({ where }: { where: { idUsuario: number } }) => {
    assert.equal(where.idUsuario, 7)
    return cuenta
  } } } as unknown as PrismaClient
}

test('tras iniciar sesión una cuenta activa tiene como destino el panel', async () => {
  assert.equal(await destinoConSesion(base({ activo: true, debeCambiarContrasena: false }), { user: { idUsuario: 7 } }), '/dashboard')
})

test('el cambio obligatorio depende de la base y no del indicador anterior del token', async () => {
  assert.equal(await destinoConSesion(base({ activo: true, debeCambiarContrasena: true }), { user: { idUsuario: 7 } }), '/acceso/cambiar-contrasena')
  const sesionVieja = { user: { idUsuario: 7, debeCambiarContrasena: true } }
  assert.equal(await destinoConSesion(base({ activo: true, debeCambiarContrasena: false }), sesionVieja), '/dashboard')
})

test('sin sesión válida o con cuenta deshabilitada se permite mostrar el login sin ciclos', async () => {
  const db = base({ activo: true, debeCambiarContrasena: false })
  for (const sesion of [null, { user: { idUsuario: 0 } }, { user: { idUsuario: NaN } }]) assert.equal(await destinoConSesion(db, sesion), null)
  assert.equal(await destinoConSesion(base(null), { user: { idUsuario: 7 } }), null)
  assert.equal(await destinoConSesion(base({ activo: false, debeCambiarContrasena: false }), { user: { idUsuario: 7 } }), null)
})

test('tras cerrar sesión el acceso no consulta ni reutiliza la cuenta anterior', async () => {
  const db = { usuario: { findUnique: async () => { throw new Error('No debe consultar sin sesión') } } } as unknown as PrismaClient
  assert.equal(await destinoConSesion(db, null), null)
})

test('la decisión se actualiza si la cuenta cambia mientras sigue existiendo el token', async () => {
  const cuenta = { activo: true, debeCambiarContrasena: true }
  const db = base(cuenta)
  const sesion = { user: { idUsuario: 7 } }
  assert.equal(await destinoConSesion(db, sesion), '/acceso/cambiar-contrasena')
  cuenta.debeCambiarContrasena = false
  assert.equal(await destinoConSesion(db, sesion), '/dashboard')
  cuenta.activo = false
  assert.equal(await destinoConSesion(db, sesion), null)
})
