import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  claveElecciones, eleccionesIniciales, partePendiente, resolverCombo, validarDefinicionCombo,
  type GrupoCombo, type OpcionCombo,
} from '../src/lib/combos/combos-reglas'
import { BASE_OPCION_SURTIDA, opcionesDeCategoria } from '../src/lib/combos/combos-consultas'
import { alternarPermitido, eligeCliente, errorDePartes, parteDe, parteVacia, ponerExtra, partesIniciales, partesParaGuardar, plantillaCombo, resumenParte } from '../src/lib/combos/combos-formulario'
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
    idProducto: 10, nombre: 'Papas', precio: 3000, categoria: { nombre: 'Papas fritas' },
    variaciones: [{ idVariacion: 1, nombre: 'Chica', precioAdicional: 0 }, { idVariacion: 2, nombre: 'Grande', precioAdicional: 1500 }],
  }
  const cola = { idProducto: 11, nombre: 'Cola', precio: 2000, categoria: { nombre: 'Bebidas' }, variaciones: [] }
  const lima = { ...cola, idProducto: 12, nombre: 'Lima' }
  const todos = [papasClasicas, cola, lima]
  const con = (nombre: string, cantidades: [number, number][]) => ({
    ...parteVacia({ idCategoria: 1, nombre }, []),
    productos: cantidades.map(([idProducto, cantidad]) => ({ idProducto, cantidad, recargos: {} })),
  })
  const guardado = partesParaGuardar([con('Papas', [[10, 1]]), con('Bebida', [[11, 2], [12, 1]])], todos)
  // Cada cantidad es un grupo; el tamaño más barato viene marcado y los demás suman la diferencia.
  assert.deepEqual(guardado.map((g) => [g.nombre, g.cantidad]), [['Papas', 1], ['Bebida', 2], ['Bebida 2', 1]])
  assert.deepEqual(guardado[0].opciones.map((o) => [o.idVariacion, o.recargo, o.predeterminada]), [[1, 0, true], [2, 1500, false]])
  assert.deepEqual(validarDefinicionCombo(guardado), guardado)
  // Al volver a editar, las dos bebidas quedan en una tarjeta y se guarda igual.
  const enCategorias = todos.map((p) => ({ ...p, categoria: { idCategoria: p.idProducto === 10 ? 1 : 2, nombre: p.categoria.nombre } }))
  const editado = partesIniciales(guardado, enCategorias)
  assert.deepEqual(editado.map((p) => p.nombre), ['Papas', 'Bebida'])
  assert.deepEqual(partesParaGuardar(editado, enCategorias), guardado)
  // Un combo viejo donde el cliente elige entre algunos se conserva tal cual.
  const viejo = [{ nombre: 'Bebida', cantidad: 1, opciones: [11, 12].map((idProducto) => ({ idProducto, idVariacion: null, recargo: 0, predeterminada: false })) }]
  assert.deepEqual(partesParaGuardar(partesIniciales(viejo, enCategorias), enCategorias), viejo)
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
  const partes = [{ ...parteVacia({ idCategoria: 6, nombre: 'Empanadas' }, []), cliente: eligeCliente(12) }]
  const guardado = partesParaGuardar(partes, [])
  assert.deepEqual(guardado, [{ nombre: 'Empanadas', cantidad: 12, idCategoria: 6, opciones: [] }])
  assert.deepEqual(validarDefinicionCombo(guardado), guardado)
  assert.deepEqual(partesParaGuardar(partesIniciales(guardado), []), guardado)
})

test('el combo propone sus partes según la categoría y avisa lo que falta', () => {
  const categorias = ['Hamburguesas', 'Papas fritas', 'Bebidas', 'Empanadas'].map((nombre, i) => ({ idCategoria: i + 1, nombre }))
  const partes = plantillaCombo(categorias[0], categorias)
  assert.deepEqual(partes.map((p) => [p.nombre, p.origen, p.cliente?.cantidad]), [['Hamburguesa', 1, undefined], ['Papas', 2, undefined], ['Bebida', 3, 1]])
  assert.deepEqual(plantillaCombo(categorias[3], categorias).map((p) => [p.cliente?.cantidad, p.origen]), [[12, 4]])
  const cola = { idProducto: 11, nombre: 'Cola', precio: 2000, categoria: { idCategoria: 3, nombre: 'Bebidas' }, variaciones: [] }
  assert.match(errorDePartes(partes, [cola])!, /Hamburguesa/)
  assert.equal(errorDePartes(partes.slice(2), [cola]), null)
  assert.match(errorDePartes([], [cola])!, /incluye/)
})

test('a elección del cliente: se incluye el precio más común, sin descontar', () => {
  const bebida = (idProducto: number, precio: number) => ({
    idProducto, nombre: `Bebida ${idProducto}`, precio, sucursales: [{ disponible: true, pausadoLocal: false }], variaciones: [],
  })
  const opciones = opcionesDeCategoria({ activa: true, productos: [bebida(1, 3500), bebida(2, 3500), bebida(3, 2000), bebida(4, 4000)] })
  assert.deepEqual(opciones.map((o) => o.recargo), [0, 0, 0, 500])
})

test('el cliente elige solo entre lo tildado: sin cervezas', () => {
  const bebida = (idProducto: number, nombre: string, precio: number) => ({
    idProducto, nombre, precio, categoria: { idCategoria: 3, nombre: 'Bebidas' }, variaciones: [],
  })
  const bebidas = [bebida(1, 'Agua', 2000), bebida(2, 'Cola', 3000), bebida(3, 'Sprite', 3000), bebida(4, 'Cerveza', 4000)]
  const parte = { ...parteVacia({ idCategoria: 3, nombre: 'Bebida' }, []), cliente: eligeCliente(1) }
  // Todo tildado: es la categoría entera.
  assert.equal(partesParaGuardar([parte], bebidas)[0].idCategoria, 3)
  const sinCerveza = alternarPermitido(parte, 4, bebidas)
  const [grupo] = partesParaGuardar([sinCerveza], bebidas)
  assert.deepEqual(grupo.opciones.map((o) => [o.idProducto, o.recargo]), [[1, 0], [2, 0], [3, 0]])
  assert.deepEqual(validarDefinicionCombo([grupo]), [grupo])
  assert.equal(resumenParte(sinCerveza, bebidas), 'El cliente elige 1 entre 3')
  assert.deepEqual(partesParaGuardar(partesIniciales([grupo], bebidas), bebidas), [grupo])
  // Si queda una sola, aunque sea la cara, viene incluida sin cobrar de más.
  const soloCerveza = [1, 2, 3].reduce<ReturnType<typeof alternarPermitido>>((actual, id) => alternarPermitido(actual, id, bebidas), parte)
  assert.deepEqual(partesParaGuardar([soloCerveza], bebidas)[0].opciones.map((o) => [o.idProducto, o.recargo]), [[4, 0]])
  // Al volver a tildarla es otra vez la categoría entera.
  assert.equal(alternarPermitido(sinCerveza, 4, bebidas).cliente?.permitidos, null)
})

test('la API recibe lo elegido con forma válida', () => {
  const pedir = (combo: unknown) => validarAccionPedido({ accion: 'modificarPedido', cantidades: [], pin: '1234', items: [{ idProducto: 1, cantidad: 1, combo }] })
  const accion = pedir([{ idOpcion: 4, cantidad: 2 }])
  assert.ok(accion.accion === 'modificarPedido')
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

test('empanadas: todas al mismo precio y los gustos nuevos entran solos', () => {
  const productos = [200, 400].map((precio, i) => ({ idProducto: i + 1, nombre: 'E' + i, precio: 1000 + precio, categoria: { idCategoria: 6, nombre: 'Empanadas' }, variaciones: [] }))
  const parte = parteDe({ idCategoria: 6, nombre: 'Empanadas' }, [])
  assert.deepEqual(partesParaGuardar([parte], productos), [{ nombre: 'Empanadas', cantidad: 12, idCategoria: 6, sinRecargo: true, opciones: [] }])
  assert.equal(partesIniciales(partesParaGuardar([parte], productos), productos)[0].cliente?.sinRecargo, true)
})

test('un extra escrito a mano se guarda y vuelve al editar', () => {
  const productos = [1, 2].map((id) => ({ idProducto: id, nombre: 'B' + id, precio: 1000, categoria: { idCategoria: 3, nombre: 'Bebida' }, variaciones: [] }))
  const parte = ponerExtra({ ...parteVacia({ idCategoria: 3, nombre: 'Bebida' }, []), cliente: eligeCliente(1) }, productos[1], '700')
  const guardado = partesParaGuardar([parte], productos)
  assert.deepEqual(guardado[0].opciones.map((o) => o.recargo), [0, 700])
  assert.equal(partesIniciales(guardado, productos)[0].cliente?.sinRecargo, undefined)
})
