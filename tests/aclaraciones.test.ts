import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_ACLARACION_ITEM, claveCombinacion, validarAccionPedido } from '../src/lib/pedidos/pedidos-validacion'
import { agregarLinea, armarLinea, normalizarGuardado, reconciliarConMenu, reemplazarLinea, carritoVencido } from '../src/lib/pedidos/carrito'
import { itemsParaPedido } from '../src/lib/pedidos/items-pedido'
import { aclaracionesPorDefecto, ejemploAclaracion } from '../src/lib/productos/sugerencias-categorias'

const producto = { idProducto: 1, nombre: 'Hamburguesa', precio: 5000, variaciones: [], extras: [], permiteAclaraciones: true }
const linea = (aclaracion?: string) => armarLinea(producto, { idVariacion: null, extras: [], cantidad: 1, aclaracion })!
const pedir = (items: unknown) => validarAccionPedido({ accion: 'modificarPedido', cantidades: [], pin: '1234', items })

test('sin aclaración la combinación se identifica como antes', () => {
  assert.equal(claveCombinacion(1, null, []), '1|-|')
  assert.equal(claveCombinacion(1, null, [], '   '), '1|-|')
})

test('notas distintas van en líneas separadas y las iguales se suman', () => {
  assert.equal(linea('Sin  cebolla ').aclaracion, 'Sin cebolla')
  assert.equal(linea('Sin cebolla').clave, linea('sin cebolla').clave)
  let items = agregarLinea([], linea('sin cebolla')).items
  items = agregarLinea(items, linea()).items
  items = agregarLinea(items, linea('SIN CEBOLLA')).items
  assert.deepEqual(items.map((item) => [item.aclaracion, item.cantidad]), [['sin cebolla', 2], [undefined, 1]])
  assert.equal(normalizarGuardado(JSON.parse(JSON.stringify(items))).length, 2)
})

test('editar reemplaza la línea en su lugar y la junta si queda igual a otra', () => {
  const items = [linea('sin cebolla'), linea()]
  const cambiada = reemplazarLinea(items, items[0].clave, linea('sin tomate')).items
  assert.deepEqual(cambiada.map((item) => item.aclaracion), ['sin tomate', undefined])
  const juntas = reemplazarLinea(items, items[0].clave, linea()).items
  assert.deepEqual(juntas.map((item) => [item.aclaracion, item.cantidad]), [[undefined, 2]])
  assert.equal(reemplazarLinea(items, items[1].clave, { ...linea(), cantidad: 3 }).items[1].cantidad, 3)
})

test('una categoría sin aclaraciones no las acepta y las saca del carrito', () => {
  const sinNotas = { ...producto, permiteAclaraciones: false }
  assert.equal(armarLinea(sinNotas, { idVariacion: null, extras: [], cantidad: 1, aclaracion: 'sin hielo' }), null)
  assert.equal(reconciliarConMenu([linea('sin hielo'), linea()], [sinNotas]).items.length, 1)
})

test('la API recibe la aclaración limpia, con tope y sin líneas repetidas', () => {
  const accion = pedir([{ idProducto: 1, cantidad: 1, aclaracion: ' sin\ncebolla ' }, { idProducto: 1, cantidad: 1, aclaracion: '' }])
  assert.ok(accion.accion === 'modificarPedido')
  assert.deepEqual(accion.items.map((item) => item.aclaracion), ['sin cebolla', undefined])
  assert.throws(() => pedir([{ idProducto: 1, cantidad: 1, aclaracion: 'a'.repeat(MAX_ACLARACION_ITEM + 1) }]), /100 caracteres/)
  assert.throws(() => pedir([{ idProducto: 1, cantidad: 1, aclaracion: 5 }]), /100 caracteres/)
  assert.throws(() => pedir([{ idProducto: 1, cantidad: 1, aclaracion: 'x' }, { idProducto: 1, cantidad: 2, aclaracion: 'X' }]), /repetido/)
})

test('el personal manda juntas las líneas que quedaron iguales', () => {
  const items = itemsParaPedido([
    { idProducto: 1, cantidad: 2, aclaracion: 'sin cebolla' },
    { idProducto: 1, cantidad: 1 },
    { idProducto: 1, cantidad: 1, aclaracion: 'Sin cebolla' },
  ])
  assert.deepEqual(items.map((item) => item.cantidad), [3, 1])
})

test('el ejemplo de aclaración va según la categoría', () => {
  assert.equal(ejemploAclaracion('Hamburguesas'), 'sin cebolla')
  assert.equal(ejemploAclaracion(' Bebidas '), 'que no esté fría')
  assert.equal(ejemploAclaracion('Pizzas especiales'), 'sin aceitunas')
  assert.equal(ejemploAclaracion('Wraps'), 'sin sal')
})

test('Bebidas arranca sin aclaraciones y el resto con ellas', () => {
  assert.equal(aclaracionesPorDefecto(' bebidas '), false)
  assert.equal(aclaracionesPorDefecto('Hamburguesas'), true)
  assert.equal(aclaracionesPorDefecto('Wraps'), true)
})

test('el carrito vence a los 30 minutos sin uso, y los de antes de la regla también', () => {
  const ahora = 10_000_000
  assert.equal(carritoVencido(ahora - 29 * 60_000, ahora), false)
  assert.equal(carritoVencido(ahora - 31 * 60_000, ahora), true)
  assert.equal(carritoVencido(null, ahora), true)
})
