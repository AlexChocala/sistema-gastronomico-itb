import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Prisma } from '@prisma/client'
import { calcularLineas } from '../src/lib/pedidos/pedidos-online'
import { ErrorPedido, type ItemPedidoOnline } from '../src/lib/pedidos/pedidos-validacion'

function baseSimulada({ asignado = true, combo = false } = {}) {
  return {
    producto: { findMany: async ({ select }: { select: { sucursales: { where: { idSucursal: number }; select: { pausadoLocal?: boolean } } } }) => {
      assert.equal(select.sucursales.select.pausadoLocal, true)
      const pausadoLocal = select.sucursales.where.idSucursal === 1
      return [{
        idProducto: 1, nombre: 'Producto', precio: 1000, activo: true,
        categoria: { activa: true, permiteAclaraciones: true },
        sucursales: [{ disponible: asignado, pausadoLocal: combo ? false : pausadoLocal }],
        variaciones: [], extras: [],
        gruposCombo: combo ? [{
          idGrupo: 10, nombre: 'Principal', cantidad: 1, opciones: [{
            idOpcion: 20, idProducto: 2, idVariacion: null, recargo: 0, predeterminada: true,
            producto: { nombre: 'Componente', activo: true, categoria: { activa: true }, sucursales: [{ disponible: true, pausadoLocal }] },
            variacion: null,
          }],
        }] : [],
      }]
    } },
  } as unknown as Prisma.TransactionClient
}

const items: ItemPedidoOnline[] = [{ idProducto: 1, cantidad: 1, idVariacion: null, extras: [] }]
const noDisponible = (error: unknown) => {
  assert.ok(error instanceof ErrorPedido)
  assert.equal(error.estado, 409)
  assert.deepEqual(error.extra.productosNoDisponibles, [1])
  return true
}

test('un carrito anterior a la pausa no puede confirmar el producto en ese local', async () => {
  await assert.rejects(calcularLineas(baseSimulada(), 1, items), noDisponible)
})

test('la pausa de una sucursal no bloquea el mismo producto en otra', async () => {
  const resultado = await calcularLineas(baseSimulada(), 2, items)
  assert.equal(resultado.total, 1000)
  assert.equal(resultado.lineas[0].idProducto, 1)
})

test('la disponibilidad local no permite vender un producto retirado de la sucursal', async () => {
  await assert.rejects(calcularLineas(baseSimulada({ asignado: false }), 2, items), noDisponible)
})

test('un componente pausado impide confirmar el combo solo en la sucursal afectada', async () => {
  const elegidos: ItemPedidoOnline[] = [{ ...items[0], combo: [{ idOpcion: 20, cantidad: 1 }] }]
  await assert.rejects(calcularLineas(baseSimulada({ combo: true }), 1, elegidos), noDisponible)
  const resultado = await calcularLineas(baseSimulada({ combo: true }), 2, elegidos)
  assert.equal(resultado.total, 1000)
  assert.equal(resultado.lineas[0].componentes.length, 1)
})
