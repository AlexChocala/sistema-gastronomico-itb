import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { marcarAgotado, sinAgotados, validarMarca, type ExtraAgotado } from '../src/lib/productos/extras-sucursal'

test('un extra agotado solo en un producto sale de ese producto', () => {
  const extras = [{ extra: { idExtra: 1 } }, { extra: { idExtra: 2 } }]
  assert.deepEqual(sinAgotados(extras, [{ idExtra: 2 }]).map((e) => e.extra.idExtra), [1])
  assert.equal(sinAgotados(extras).length, 2)
})

test('la marca exige extra, estado y un producto válido o ninguno', () => {
  assert.deepEqual(validarMarca({ idExtra: 3, agotado: true }), { idExtra: 3, idProducto: null, agotado: true })
  for (const malo of [null, {}, { idExtra: 3 }, { idExtra: '3', agotado: true }, { idExtra: 3, idProducto: 0, agotado: true }]) {
    assert.throws(() => validarMarca(malo), /Indicá el extra/)
  }
})

// Base de mentira: guarda las filas en memoria.
function baseDe(filas: (ExtraAgotado & { idSucursal: number })[]) {
  const igual = (a: Record<string, unknown>, b: Record<string, unknown>) => Object.keys(b).every((k) => a[k] === b[k])
  return {
    extra: { findUnique: async () => ({ idExtra: 1 }) },
    productoExtra: { findUnique: async ({ where }: { where: { idProducto_idExtra: { idProducto: number } } }) => (where.idProducto_idExtra.idProducto === 10 ? { idExtra: 1 } : null) },
    sucursalExtraAgotado: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => filas.find((f) => igual(f, where)) ?? null,
      create: async ({ data }: { data: ExtraAgotado & { idSucursal: number } }) => { filas.push(data) },
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        for (let i = filas.length - 1; i >= 0; i--) if (igual(filas[i], where)) filas.splice(i, 1)
      },
    },
  } as unknown as PrismaClient
}

test('marcar no duplica, no toca otras sucursales y desmarcar borra solo lo pedido', async () => {
  const filas: (ExtraAgotado & { idSucursal: number })[] = [{ idSucursal: 2, idExtra: 1, idProducto: null }]
  const db = baseDe(filas)
  await marcarAgotado(db, 1, { idExtra: 1, agotado: true })
  await marcarAgotado(db, 1, { idExtra: 1, agotado: true })
  await marcarAgotado(db, 1, { idExtra: 1, idProducto: 10, agotado: true })
  assert.equal(filas.length, 3)
  await marcarAgotado(db, 1, { idExtra: 1, agotado: false })
  assert.deepEqual(filas.map((f) => [f.idSucursal, f.idProducto]), [[2, null], [1, 10]])
  await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, idProducto: 99, agotado: true }), /no lo admite/)
})
