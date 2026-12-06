import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidatosDeSugerencia, elegirSugerencias, tituloSugerencias } from '../src/lib/pedidos/sugerencias-carrito'

const producto = (idProducto: number) => ({
  idProducto, nombre: `P${idProducto}`, descripcion: null, precio: 1000, imagenUrl: null,
  variaciones: [], extras: [], permiteAclaraciones: true,
})
const candidatos = candidatosDeSugerencia([
  { idCategoria: 1, nombre: 'Hamburguesas', productos: [producto(1)] },
  { idCategoria: 2, nombre: 'Bebidas', productos: [producto(2), producto(3), producto(4)] },
  { idCategoria: 3, nombre: 'Postres', productos: [producto(5)] },
])
const ids = (idsEnCarrito: number[]) => elegirSugerencias(candidatos, idsEnCarrito).map((s) => s.producto.idProducto)

test('sugiere hasta tres, alternando bebidas y postres, y nada de otras categorías', () => {
  assert.deepEqual(ids([1]), [2, 5, 3])
  assert.equal(tituloSugerencias(elegirSugerencias(candidatos, [1])), '¿Sumás una bebida o un postre?')
})

test('de lo que el pedido ya tiene no sugiere más', () => {
  assert.deepEqual(ids([1, 4]), [5])
  assert.deepEqual(ids([5]), [2, 3, 4])
  assert.deepEqual(ids([2, 5]), [])
  assert.equal(tituloSugerencias(elegirSugerencias(candidatos, [5])), '¿Sumás una bebida?')
})
