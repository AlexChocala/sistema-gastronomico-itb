import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { listarAgotados, marcarAgotado, sinAgotados, validarMarca, type ExtraAgotado } from '../src/lib/productos/extras-sucursal'

test('un extra agotado solo en un producto sale de ese producto', () => {
  const extras = [{ extra: { idExtra: 1 } }, { extra: { idExtra: 2 } }]
  assert.deepEqual(sinAgotados(extras, [{ idExtra: 2 }]).map((e) => e.extra.idExtra), [1])
  assert.equal(sinAgotados(extras).length, 2)
})

test('la marca exige extra, estado y un producto válido o ninguno', () => {
  assert.deepEqual(validarMarca({ idExtra: 3, agotado: true }), { idExtra: 3, idProducto: null, agotado: true })
  for (const malo of [null, [], {}, { idExtra: 3 }, { idExtra: '3', agotado: true }, { idExtra: 3, idProducto: 0, agotado: true },
    { idExtra: 3, agotado: true, idSucursal: 2 }, { idExtra: 3, agotado: true, precioAdicional: 1 },
    { idExtra: 3, agotado: true, activo: true }, { idExtra: Infinity, agotado: true }]) {
    assert.throws(() => validarMarca(malo), /Indicá el extra/)
  }
})

// Base de mentira: guarda las filas en memoria.
function baseDe(filas: (ExtraAgotado & { idSucursal: number })[], activa = true) {
  const igual = (a: Record<string, unknown>, b: Record<string, unknown>) => Object.keys(b).every((k) => a[k] === b[k])
  const doble = {
    sucursal: { findUnique: async () => ({ activa }) },
    extra: { findFirst: async ({ where }: { where: {
      idExtra: number; activo: boolean; categoria: { activa: boolean }
      productos: { some: { idProducto?: number; producto: { activo: boolean; categoria: { activa: boolean }; sucursales: { some: { idSucursal: number; disponible: boolean } } } } }
    } }) => {
      const producto = where.productos.some
      assert.equal(where.activo, true)
      assert.equal(where.categoria.activa, true)
      assert.equal(producto.producto.activo, true)
      assert.equal(producto.producto.categoria.activa, true)
      assert.equal(producto.producto.sucursales.some.disponible, true)
      // El 10 admite el extra 1 en el local 1; el 20 solo existe en el local 2.
      const local = producto.producto.sucursales.some.idSucursal
      const admitidos = local === 1 ? [10] : [20]
      return where.idExtra === 1 && (producto.idProducto === undefined || admitidos.includes(producto.idProducto))
        ? { idExtra: 1 } : null
    } },
    sucursalProducto: { findMany: async ({ where }: { where: { idSucursal: number } }) => [{ idProducto: where.idSucursal === 1 ? 10 : 20 }] },
    sucursalExtraAgotado: {
      findMany: async ({ where }: { where: Record<string, unknown> }) => filas.filter(f => igual(f, where)),
      findFirst: async ({ where }: { where: Record<string, unknown> }) => filas.find((f) => igual(f, where)) ?? null,
      create: async ({ data }: { data: ExtraAgotado & { idSucursal: number } }) => { filas.push(data) },
      deleteMany: async ({ where }: { where: Record<string, unknown> }) => {
        for (let i = filas.length - 1; i >= 0; i--) if (igual(filas[i], where)) filas.splice(i, 1)
      },
    },
    $transaction: async <T>(accion: (tx: PrismaClient) => Promise<T>, opciones: { isolationLevel: string }) => {
      assert.equal(opciones.isolationLevel, 'Serializable')
      return accion(db)
    },
  }
  const db = doble as unknown as PrismaClient
  return db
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
  await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, idProducto: 99, agotado: true }), /esta sucursal/)
})

test('un producto ajeno o no asignado se rechaza tanto al agotar como al reponer', async () => {
  const filas: (ExtraAgotado & { idSucursal: number })[] = [{ idSucursal: 1, idExtra: 1, idProducto: 20 }]
  const db = baseDe(filas)
  for (const agotado of [true, false]) {
    for (const idProducto of [20, 99]) {
      await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, idProducto, agotado }), /esta sucursal/)
    }
  }
  assert.deepEqual(filas, [{ idSucursal: 1, idExtra: 1, idProducto: 20 }])
})

test('un extra inexistente o sin productos en el local no puede cambiarse', async () => {
  const filas: (ExtraAgotado & { idSucursal: number })[] = []
  for (const agotado of [true, false]) {
    await assert.rejects(marcarAgotado(baseDe(filas), 1, { idExtra: 99, agotado }), /esta sucursal/)
  }
  assert.equal(filas.length, 0)
})

test('una sucursal deshabilitada no puede consultar ni cambiar los agotados', async () => {
  const filas: (ExtraAgotado & { idSucursal: number })[] = [{ idSucursal: 1, idExtra: 1, idProducto: null }]
  const db = baseDe(filas, false)
  await assert.rejects(listarAgotados(db, 1), /no está habilitada/)
  for (const agotado of [true, false]) {
    await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, agotado }), /no está habilitada/)
  }
  assert.equal(filas.length, 1)
})

test('el listado de agotados se limita a la sucursal solicitada por el servidor', async () => {
  const db = baseDe([{ idSucursal: 1, idExtra: 1, idProducto: 10 }, { idSucursal: 2, idExtra: 1, idProducto: null }])
  const datos = await listarAgotados(db, 1)
  assert.deepEqual(datos.idProductos, [10])
  assert.deepEqual(datos.agotados.map(a => a.idProducto), [10])
})

test('solo el administrador puede preparar un agotado general sin productos asignados', async () => {
  const filas: (ExtraAgotado & { idSucursal: number })[] = []
  const db = baseDe(filas)
  const lectura = mock.method(db.extra, 'findFirst', async ({ where }: { where: { productos?: unknown } }) => {
    return where.productos === undefined ? { idExtra: 1 } : null
  })
  try {
    await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, agotado: true }), /esta sucursal/)
    await marcarAgotado(db, 1, { idExtra: 1, agotado: true }, true)
    assert.equal(filas.length, 1)
    // La excepción nunca permite cambiar un producto ajeno, ni siquiera al administrador.
    await assert.rejects(marcarAgotado(db, 1, { idExtra: 1, idProducto: 20, agotado: true }, true), /esta sucursal/)
    await marcarAgotado(db, 1, { idExtra: 1, agotado: false }, true)
    assert.equal(filas.length, 0)
  } finally {
    lectura.mock.restore()
  }
})
