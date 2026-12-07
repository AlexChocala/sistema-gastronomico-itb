import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  claveElecciones, eleccionesIniciales, partePendiente, resolverCombo, validarDefinicionCombo,
  type GrupoCombo, type OpcionCombo,
} from '../src/lib/combos/combos-reglas'
import { BASE_OPCION_SURTIDA, opcionesDeCategoria } from '../src/lib/combos/combos-consultas'
import { parteNueva, parteSurtida, partesIniciales, partesParaGuardar, resumenParte } from '../src/lib/combos/combos-formulario'
import { armarLinea, normalizarGuardado, reconciliarConMenu } from '../src/lib/pedidos/carrito'
import { validarAccionPedido } from '../src/lib/pedidos/pedidos-validacion'

const opcion = (idOpcion: number, nombre: string, recargo = 0, predeterminada = false): OpcionCombo => (
  { idOpcion, idProducto: idOpcion + 100, idVariacion: null, nombre, recargo, predeterminada }
)
const hamburguesa: GrupoCombo = { idGrupo: 1, nombre: 'Hamburguesa', cantidad: 1, opciones: [opcion(1, 'Hamburguesa doble')] }
const papas: GrupoCombo = { idGrupo: 2, nombre: 'Papas', cantidad: 1, opciones: [opcion(2, 'Chicas', 0, true), opcion(3, 'Medianas', 800)] }
const bebidas: GrupoCombo = { idGrupo: 3, nombre: 'Bebidas', cantidad: 2, opciones: [opcion(4, 'Cola'), opcion(5, 'Lima')] }
const sabores: GrupoCombo = { idGrupo: 4, nombre: 'Sabores', cantidad: 12, opciones: [opcion(6, 'Carne', 200), opcion(7, 'Jamón y queso')] }

test('abre con lo incluido y lo marcado; lo demás hay que elegirlo', () => {
  const inicial = eleccionesIniciales([hamburguesa, papas, bebidas])
  assert.deepEqual(inicial, [{ idOpcion: 1, cantidad: 1 }, { idOpcion: 2, cantidad: 1 }])
  const pendiente = partePendiente([hamburguesa, papas, bebidas], inicial)
  assert.equal(pendiente?.grupo.nombre, 'Bebidas')
  assert.equal(pendiente?.faltan, 2)
})

test('dos bebidas pueden ser iguales y la parte fija se completa sola', () => {
  const { componentes, recargo } = resolverCombo([hamburguesa, papas, bebidas], [{ idOpcion: 3, cantidad: 1 }, { idOpcion: 4, cantidad: 2 }])
  assert.deepEqual(componentes.map((c) => [c.nombreGrupo, c.nombre, c.cantidad]), [
    ['Hamburguesa', 'Hamburguesa doble', 1], ['Papas', 'Medianas', 1], ['Bebidas', 'Cola', 2],
  ])
  assert.equal(recargo, 800)
})

test('docena surtida: tienen que ser exactamente 12 y el recargo es por unidad', () => {
  const elegir = (carne: number, jyq: number) => [{ idOpcion: 6, cantidad: carne }, { idOpcion: 7, cantidad: jyq }]
  assert.equal(resolverCombo([sabores], elegir(6, 6)).recargo, 1200)
  assert.equal(partePendiente([sabores], elegir(5, 4))?.faltan, 3)
  assert.throws(() => resolverCombo([sabores], elegir(6, 5)), /hay que elegir 12/)
  assert.throws(() => resolverCombo([sabores], elegir(7, 6)), /hay que elegir 12/)
})

test('rechaza opciones ajenas, repetidas, cantidades raras y partes sin opciones', () => {
  assert.throws(() => resolverCombo([papas], [{ idOpcion: 99, cantidad: 1 }]), /ya no está disponible/)
  assert.throws(() => resolverCombo([bebidas], [{ idOpcion: 4, cantidad: 1 }, { idOpcion: 4, cantidad: 1 }]), /ya no está disponible/)
  assert.throws(() => resolverCombo([bebidas], [{ idOpcion: 4, cantidad: 1.5 }]), /ya no está disponible/)
  assert.throws(() => resolverCombo([{ ...papas, opciones: [] }], []), /no tiene opciones/)
})

test('carrito: el combo incompleto no entra, suma recargos y separa elecciones distintas', () => {
  const producto = { idProducto: 1, nombre: 'Combo', precio: 10000, variaciones: [], extras: [], combo: [hamburguesa, papas, bebidas] }
  const armar = (elegido: { idOpcion: number; cantidad: number }[]) => (
    armarLinea(producto, { idVariacion: null, extras: [], cantidad: 1, combo: elegido })
  )
  assert.equal(armar([{ idOpcion: 3, cantidad: 1 }]), null)
  const linea = armar([{ idOpcion: 3, cantidad: 1 }, { idOpcion: 4, cantidad: 2 }])!
  assert.equal(linea.precioUnitario, 10800)
  assert.deepEqual(linea.componentes?.map((c) => [c.texto, c.recargo]), [['Hamburguesa doble', 0], ['Medianas', 800], ['2 × Cola', 0]])
  assert.notEqual(linea.clave, armar([{ idOpcion: 2, cantidad: 1 }, { idOpcion: 4, cantidad: 2 }])!.clave)
  assert.equal(normalizarGuardado(JSON.parse(JSON.stringify([linea])))[0].clave, linea.clave)
  // Si una opción elegida deja de ofrecerse, la línea sale del carrito.
  const sinCola = { ...producto, combo: [hamburguesa, papas, { ...bebidas, opciones: [opcion(5, 'Lima'), opcion(8, 'Agua')] }] }
  assert.equal(reconciliarConMenu([linea], [sinCola]).items.length, 0)
})

test('al cargar se elige el producto: los tamaños y sus diferencias de precio salen solos', () => {
  const papasClasicas = {
    idProducto: 10, nombre: 'Papas', categoria: { nombre: 'Papas fritas' },
    variaciones: [{ idVariacion: 1, nombre: 'Chica', precioAdicional: 0 }, { idVariacion: 2, nombre: 'Grande', precioAdicional: 1500 }],
  }
  const cola = { idProducto: 11, nombre: 'Cola', categoria: { nombre: 'Bebidas' }, variaciones: [] }
  const lima = { ...cola, idProducto: 12, nombre: 'Lima' }
  const todos = [papasClasicas, cola, lima]
  const partes = [parteNueva(papasClasicas, [])]
  partes.push(parteNueva(cola, partes))
  partes[1].productos.push({ idProducto: 12, recargos: { 0: '300' } })
  const guardado = partesParaGuardar(partes, todos)
  assert.deepEqual(guardado.map((g) => g.nombre), ['Papas fritas', 'Bebidas'])
  // Un solo producto con tamaños: el más barato viene marcado y los demás suman la diferencia.
  assert.deepEqual(guardado[0].opciones.map((o) => [o.idVariacion, o.recargo, o.predeterminada]), [[1, 0, true], [2, 1500, false]])
  // Varios productos: ninguno marcado.
  assert.deepEqual(guardado[1].opciones.map((o) => [o.idProducto, o.recargo, o.predeterminada]), [[11, 0, false], [12, 300, false]])
  assert.deepEqual(validarDefinicionCombo(guardado), guardado)
  // Al volver a editar queda igual.
  assert.deepEqual(partesParaGuardar(partesIniciales(guardado), todos), guardado)
  assert.equal(parteNueva(lima, partes).nombre, 'Bebidas 2')
  // Cada parte dice en una línea qué va a pasar.
  assert.deepEqual(partes.map((parte) => resumenParte(parte, todos)), ['El cliente elige el tamaño.', 'El cliente elige 1.'])
  assert.equal(resumenParte(parteNueva(cola, []), todos), 'Viene incluido.')
  assert.equal(resumenParte({ ...partes[1], cantidad: '2' }, todos), 'El cliente elige 2 y puede repetir.')
})

test('docena surtida: toma la categoría, solo lo disponible, y cobra la diferencia de los sabores caros', () => {
  const sabor = (idProducto: number, precio: number, disponible: boolean) => ({
    idProducto, nombre: `Sabor ${idProducto}`, precio, sucursales: [{ disponible, pausadoLocal: false }], variaciones: [{ idVariacion: idProducto * 10 }],
  })
  const opciones = opcionesDeCategoria({ activa: true, productos: [sabor(1, 2000, true), sabor(2, 2200, true), sabor(3, 2000, false)] })
  assert.deepEqual(opciones.map((o) => [o.idOpcion - BASE_OPCION_SURTIDA, o.idVariacion, o.recargo]), [[1, 10, 0], [2, 20, 200]])
  const docena: GrupoCombo = { idGrupo: 9, nombre: 'Empanadas', cantidad: 12, opciones }
  const { recargo, componentes } = resolverCombo([docena], [{ idOpcion: BASE_OPCION_SURTIDA + 1, cantidad: 6 }, { idOpcion: BASE_OPCION_SURTIDA + 2, cantidad: 6 }])
  assert.equal(recargo, 1200)
  assert.equal(componentes.reduce((suma, c) => suma + c.cantidad, 0), 12)
  assert.deepEqual(opcionesDeCategoria({ activa: false, productos: [sabor(1, 2000, true)] }), [])
  // Un sabor pausado en el local no se ofrece.
  const pausado = { ...sabor(4, 2000, true), sucursales: [{ disponible: true, pausadoLocal: true }] }
  assert.deepEqual(opcionesDeCategoria({ activa: true, productos: [pausado] }), [])
  assert.throws(() => validarDefinicionCombo([{ nombre: 'Empanadas', cantidad: 1, permiteCombinar: true, idCategoria: 6, opciones: [] }]))
  // Se carga y se vuelve a editar igual.
  const partes = [parteSurtida({ idCategoria: 6, nombre: 'Empanadas' }, [])]
  const guardado = partesParaGuardar(partes, [])
  assert.deepEqual(guardado, [{ nombre: 'Empanadas', cantidad: 12, idCategoria: 6, opciones: [] }])
  assert.deepEqual(validarDefinicionCombo(guardado), guardado)
  assert.deepEqual(partesParaGuardar(partesIniciales(guardado), []), guardado)
})

test('la API recibe lo elegido con forma válida', () => {
  const pedir = (combo: unknown) => validarAccionPedido({ accion: 'agregarProductos', pin: '1234', items: [{ idProducto: 1, cantidad: 1, combo }] })
  const accion = pedir([{ idOpcion: 4, cantidad: 2 }])
  assert.ok(accion.accion === 'agregarProductos')
  assert.deepEqual(accion.items[0].combo, [{ idOpcion: 4, cantidad: 2 }])
  for (const malo of ['x', [{ idOpcion: 4, cantidad: 0 }], [{ idOpcion: 4, cantidad: 1 }, { idOpcion: 4, cantidad: 1 }], [null]]) {
    assert.throws(() => pedir(malo), /combo/)
  }
})

test('la clave de lo elegido no depende del orden', () => {
  assert.equal(
    claveElecciones([{ idOpcion: 5, cantidad: 1 }, { idOpcion: 2, cantidad: 2 }]),
    claveElecciones([{ idOpcion: 2, cantidad: 2 }, { idOpcion: 5, cantidad: 1 }]),
  )
})

test('al cargar un combo se revisan nombres, cantidades, opciones y recargos', () => {
  const parte = { nombre: ' Papas ', cantidad: 1, opciones: [{ idProducto: 1, idVariacion: 2, recargo: 0, predeterminada: true }] }
  assert.equal(validarDefinicionCombo([parte])[0].nombre, 'Papas')
  const fallan = [
    [{ ...parte, nombre: '' }],
    [parte, { ...parte, nombre: 'papas' }],
    [{ ...parte, cantidad: 0 }],
    [{ ...parte, cantidad: 25 }],
    [{ ...parte, opciones: [] }],
    [{ ...parte, opciones: [parte.opciones[0], parte.opciones[0]] }],
    [{ ...parte, opciones: [{ ...parte.opciones[0], recargo: -1 }] }],
    [{ ...parte, opciones: [parte.opciones[0], { ...parte.opciones[0], idVariacion: 3 }] }],
  ]
  for (const definicion of fallan) assert.throws(() => validarDefinicionCombo(definicion))
})
