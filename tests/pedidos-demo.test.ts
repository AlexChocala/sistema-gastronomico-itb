import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planPedidosDemo, type SucursalDemo } from '../src/lib/pedidos/datos-demo'

const local: SucursalDemo = { idSucursal: 1, nombre: 'Local de prueba', activa: true, idUsuario: 7, productos: [
  { idProducto: 10, precio: 1000, variacion: { idVariacion: 2, precioAdicional: 500 } },
] }
const ahora = new Date('2026-12-10T21:00:00Z')

test('el plan nunca carga pedidos en sucursales deshabilitadas', () => {
  const plan = planPedidosDemo([local, { ...local, idSucursal: 2, activa: false }], ahora)
  assert.deepEqual(plan.map(p => p.sucursal.idSucursal), [1])
})

test('el plan incluye entregados y no entregados, sin fechas futuras y con precios de la variación', () => {
  const [plan] = planPedidosDemo([local], ahora, 10, 7)
  assert.equal(plan.pedidos.filter(p => p.entregado).length, 5)
  assert.equal(plan.pedidos.filter(p => !p.entregado).length, 5)
  for (const p of plan.pedidos) {
    assert.ok(p.fecha <= ahora)
    assert.ok(ahora.getTime() - p.fecha.getTime() < 7 * 86400000)
    assert.equal(p.precioUnitario, 1500)
    assert.equal(p.total, p.cantidad * p.precioUnitario)
  }
})

test('un local sin personal o sin productos válidos se informa y no recibe pedidos', () => {
  for (const sucursal of [{ ...local, idUsuario: null }, { ...local, productos: [] }, { ...local, productos: [{ idProducto: 10, precio: NaN, variacion: null }] }]) {
    const [plan] = planPedidosDemo([sucursal], ahora)
    assert.ok(plan.omitida)
    assert.equal(plan.pedidos.length, 0)
  }
})

test('se rechazan cantidades o períodos fuera del límite antes de preparar datos', () => {
  for (const cantidad of [0, 1, 51, 2.5, NaN]) assert.throws(() => planPedidosDemo([local], ahora, cantidad))
  for (const dias of [0, 32, 1.5]) assert.throws(() => planPedidosDemo([local], ahora, 10, dias))
})
