import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Prisma, PrismaClient } from '@prisma/client'
import {
  cambiarEleccionCombo, ErrorCombo, partePendiente, resolverCombo, validarDefinicionCombo,
  type EleccionCombo, type GrupoCombo,
} from '../src/lib/combos/combos-reglas'
import { partesIniciales, partesParaGuardar } from '../src/lib/combos/combos-formulario'
import { gruposComboDe, gruposVigentes } from '../src/lib/combos/combos-consultas'
import { armarLinea, normalizarGuardado, reconciliarConMenu } from '../src/lib/pedidos/carrito'
import { ErrorPedido, validarAccionPedido } from '../src/lib/pedidos/pedidos-validacion'
import { calcularLineas, detallesDe } from '../src/lib/pedidos/pedidos-online'
import { crearControladorProductos } from '../src/lib/productos/productos-administracion'

const acompanamientos: GrupoCombo = {
  idGrupo: 1, nombre: 'Acompañamientos', cantidad: 1, permiteCombinar: true,
  opciones: [
    { idOpcion: 1, idProducto: 10, idVariacion: 100, nombre: 'Papas chicas', recargo: 0, predeterminada: false },
    { idOpcion: 2, idProducto: 10, idVariacion: 101, nombre: 'Papas grandes', recargo: 800, predeterminada: false },
    { idOpcion: 3, idProducto: 11, idVariacion: null, nombre: 'Gaseosa', recargo: 300, predeterminada: false },
  ],
}
const elegir = (...ids: number[]): EleccionCombo[] => ids.map(idOpcion => ({ idOpcion, cantidad: 1 }))
const producto = { idProducto: 20, nombre: 'Combo', precio: 18000, variaciones: [], extras: [], combo: [acompanamientos] }
const armar = (...ids: number[]) => armarLinea(producto, { idVariacion: null, extras: [], cantidad: 1, combo: elegir(...ids) })

test('combinar admite solo papas, solo bebida o ambas y suma sus recargos', () => {
  for (const ids of [[1], [3], [1, 3], [2, 3]]) {
    const armado = resolverCombo([acompanamientos], elegir(...ids))
    assert.equal(armado.componentes.length, ids.length)
    assert.equal(partePendiente([acompanamientos], elegir(...ids)), null)
  }
  assert.equal(resolverCombo([acompanamientos], elegir(2, 3)).recargo, 1100)
  assert.equal(partePendiente([acompanamientos], [])?.faltan, 1)
  assert.throws(() => resolverCombo([acompanamientos], []), /al menos un producto/)
})

test('no admite dos tamaños del mismo producto ni más de una unidad', () => {
  assert.throws(() => resolverCombo([acompanamientos], elegir(1, 2)), /un solo tamaño/)
  assert.throws(() => resolverCombo([acompanamientos], [{ idOpcion: 3, cantidad: 2 }]), /una sola unidad/)
  assert.throws(() => resolverCombo([{ ...acompanamientos, cantidad: 2 }], elegir(1, 3)), /solo admite una unidad/)
})

test('cambiar tamaño conserva la bebida, quitar papas también y no afecta otras partes', () => {
  const otraParte = { idOpcion: 99, cantidad: 1 }
  const ambos = cambiarEleccionCombo(acompanamientos, [...elegir(1, 3), otraParte], 2)
  assert.deepEqual(ambos, [...elegir(3), otraParte, ...elegir(2)])
  assert.deepEqual(cambiarEleccionCombo(acompanamientos, ambos, 2, false), [...elegir(3), otraParte])
  assert.deepEqual(cambiarEleccionCombo(acompanamientos, [], 123), [])
  assert.deepEqual(cambiarEleccionCombo({ ...acompanamientos, permiteCombinar: false }, elegir(1), 3), elegir(3))
})

test('los combos existentes siguen exigiendo su cantidad exacta y permiten repetir', () => {
  const exclusivo = { ...acompanamientos, permiteCombinar: false }
  assert.throws(() => resolverCombo([exclusivo], elegir(1, 3)), /hay que elegir 1/)
  const docena = { ...exclusivo, cantidad: 12 }
  assert.equal(resolverCombo([docena], [{ idOpcion: 1, cantidad: 12 }]).componentes[0].cantidad, 12)
  assert.throws(() => resolverCombo([docena], [{ idOpcion: 1, cantidad: 11 }]), /hay que elegir 12/)
  const fija = { ...exclusivo, opciones: [acompanamientos.opciones[0]] }
  assert.equal(resolverCombo([fija], []).componentes.length, 1)
  assert.throws(() => resolverCombo([fija], [{ idOpcion: 1, cantidad: 2 }]), /hay que elegir 1/)
})

test('carrito distingue las tres elecciones, las restaura y recalcula sus precios', () => {
  const lineas = [armar(1)!, armar(3)!, armar(2, 3)!]
  assert.equal(new Set(lineas.map(linea => linea.clave)).size, 3)
  assert.equal(lineas[2].precioUnitario, 19100)
  assert.deepEqual(normalizarGuardado(JSON.parse(JSON.stringify(lineas))), lineas)
  assert.equal(armar(), null)
  const actualizado = { ...producto, combo: [{ ...acompanamientos, opciones: acompanamientos.opciones.map(o => ({ ...o, recargo: o.recargo + 100 })) }] }
  assert.equal(reconciliarConMenu([lineas[2]], [actualizado]).items[0].precioUnitario, 19300)
  const exclusiva = { ...producto, combo: [{ ...acompanamientos, permiteCombinar: false }] }
  assert.equal(reconciliarConMenu([lineas[2]], [exclusiva]).items.length, 0)
  const sinBebida = { ...producto, combo: [{ ...acompanamientos, opciones: acompanamientos.opciones.slice(0, 2) }] }
  assert.equal(reconciliarConMenu([lineas[2]], [sinBebida]).items.length, 0)
  assert.equal(reconciliarConMenu([lineas[0]], [sinBebida]).items.length, 1)
})

test('editar y volver a guardar conserva la configuración y los recargos por tamaño', () => {
  const definicion = [{ nombre: 'Acompañamientos', cantidad: 1, permiteCombinar: true, opciones: acompanamientos.opciones.map(o => ({
    idProducto: o.idProducto, idVariacion: o.idVariacion, recargo: o.recargo, predeterminada: false,
  })) }]
  const disponibles = [
    { idProducto: 10, nombre: 'Papas', precio: 3000, categoria: { nombre: 'Papas' }, variaciones: [
      { idVariacion: 100, nombre: 'Chicas', precioAdicional: 0 }, { idVariacion: 101, nombre: 'Grandes', precioAdicional: 800 },
    ] },
    { idProducto: 11, nombre: 'Gaseosa', precio: 2000, categoria: { nombre: 'Bebidas' }, variaciones: [] },
  ]
  const guardado = partesParaGuardar(partesIniciales(definicion), disponibles)
  assert.deepEqual(guardado, definicion)
  assert.deepEqual(validarDefinicionCombo(guardado), definicion)
  const exclusiva = validarDefinicionCombo([{ ...definicion[0], permiteCombinar: false }])[0]
  assert.equal(exclusiva.permiteCombinar, undefined)
})

test('valida la configuración del administrador y no acepta datos agregados o mal formados', () => {
  const parte = { nombre: 'Opciones', cantidad: 1, permiteCombinar: true, opciones: [{ idProducto: 10, idVariacion: null, recargo: 0, predeterminada: false }] }
  for (const malo of [
    { ...parte, permiteCombinar: 'true' }, { ...parte, permiteCombinar: null }, { ...parte, cantidad: 2 },
    { ...parte, otroCampo: true }, { ...parte, opciones: [null] },
    { ...parte, opciones: [{ ...parte.opciones[0], predeterminada: 'false' }] },
    { ...parte, opciones: [{ ...parte.opciones[0], idProducto: 2147483648 }] },
    { ...parte, opciones: [{ ...parte.opciones[0], recargo: Infinity }] },
  ]) assert.throws(() => validarDefinicionCombo([malo]), ErrorCombo)
})

test('la API rechaza cantidades inválidas, opciones duplicadas y precios o reglas enviados por el cliente', () => {
  const pedir = (combo: unknown) => validarAccionPedido({ accion: 'modificarPedido', cantidades: [], pin: '1234', items: [{ idProducto: 20, cantidad: 1, combo }] })
  for (const malo of [
    [null], [[1]], [{ idOpcion: 1, cantidad: 0 }], [{ idOpcion: 1, cantidad: 1.5 }],
    [{ idOpcion: 1, cantidad: 25 }], elegir(1, 1), [{ idOpcion: 1, cantidad: 1, recargo: 0 }],
    [{ idOpcion: 1, cantidad: 1, permiteCombinar: true }], Array.from({ length: 241 }, (_, i) => ({ idOpcion: i + 1, cantidad: 1 })),
  ]) assert.throws(() => pedir(malo), ErrorPedido)
  assert.equal(pedir(elegir(1, 3)).accion, 'modificarPedido')
})

test('el cálculo puro rechaza elecciones manipuladas con un error controlado', () => {
  for (const malo of [null, {}, [null], [[1]], [{ idOpcion: 1, cantidad: 1, recargo: 0 }]]) {
    assert.throws(() => resolverCombo([acompanamientos], malo as EleccionCombo[]), ErrorCombo)
  }
})

function escenarioPedido() {
  const grupos = [{
    idGrupo: 1, nombre: 'Acompañamientos', cantidad: 1, permiteCombinar: true, sinRecargo: false, categoria: null,
    opciones: acompanamientos.opciones.map(o => ({
      ...o, producto: { nombre: o.idProducto === 10 ? 'Papas' : 'Gaseosa', activo: true, categoria: { activa: true }, sucursales: [{ disponible: true, pausadoLocal: false }] },
      variacion: o.idVariacion === null ? null : { nombre: o.idVariacion === 100 ? 'Chicas' : 'Grandes', disponible: true },
    })),
  }]
  let leyoConfiguracion = false
  const tx = { producto: { findMany: async (consulta: { select: { gruposCombo: ReturnType<typeof gruposComboDe> } }) => {
    leyoConfiguracion = consulta.select.gruposCombo.select.permiteCombinar
    return [{ idProducto: 20, nombre: 'Combo', precio: 18000, activo: true, categoria: { activa: true, permiteAclaraciones: true },
      sucursales: [{ disponible: true, pausadoLocal: false }], variaciones: [], extras: [], gruposCombo: grupos }]
  } } } as unknown as Prisma.TransactionClient
  const calcular = (combo: EleccionCombo[]) => calcularLineas(tx, 1, [{ idProducto: 20, cantidad: 2, idVariacion: null, extras: [], combo }])
  return { grupos, calcular, leyoConfiguracion: () => leyoConfiguracion }
}

test('el servidor lee la configuración vigente, calcula el precio y guarda ambos componentes', async () => {
  const e = escenarioPedido()
  const resultado = await e.calcular(elegir(2, 3))
  assert.equal(e.leyoConfiguracion(), true)
  assert.equal(resultado.total, 38200)
  assert.equal(resultado.lineas[0].precioUnitario, 19100)
  assert.deepEqual(detallesDe(resultado.lineas)[0].componentes?.create.map(c => [c.idProducto, c.idVariacion, c.cantidad, c.recargoAplicado]), [[10, 101, 1, 800], [11, null, 1, 300]])
})

test('la confirmación rechaza una opción pausada, un tamaño deshabilitado o una regla que cambió', async () => {
  for (const cambio of ['pausa', 'tamano', 'regla']) {
    const e = escenarioPedido()
    if (cambio === 'pausa') e.grupos[0].opciones[2].producto.sucursales[0].pausadoLocal = true
    if (cambio === 'tamano') e.grupos[0].opciones[1].variacion!.disponible = false
    if (cambio === 'regla') e.grupos[0].permiteCombinar = false
    await assert.rejects(e.calcular(elegir(2, 3)), error => error instanceof ErrorPedido && error.estado === 409)
  }
})

test('una opción pausada no impide elegir las otras y conserva la regla de combinar', () => {
  const e = escenarioPedido()
  e.grupos[0].opciones[2].producto.sucursales[0].pausadoLocal = true
  const vigentes = gruposVigentes(e.grupos)
  assert.equal(vigentes[0].permiteCombinar, true)
  assert.equal(vigentes[0].opciones.length, 2)
  assert.equal(resolverCombo(vigentes, elegir(2)).recargo, 800)
})

test('solo el administrador guarda la regla; una definición anterior vuelve a selección exacta', async () => {
  let rol = 'admin'
  let guardados: { nombre: string; cantidad: number; permiteCombinar: boolean }[] = []
  let escrituras = 0
  const actual = { idProducto: 20, nombre: 'Combo', idCategoria: 1, precio: 18000 }
  const doble = {
    usuario: { findUnique: async () => ({ activo: true, debeCambiarContrasena: false, rol: { nombre: rol }, idSucursal: 1, sucursal: { activa: true } }) },
    producto: {
      findUnique: async () => actual,
      findUniqueOrThrow: async () => ({ ...actual, gruposCombo: structuredClone(guardados) }),
      findFirst: async () => null,
      findMany: async () => [{ idProducto: 11, nombre: 'Gaseosa', variaciones: [], _count: { gruposCombo: 0 } }],
      update: async () => { escrituras++; return actual },
    },
    comboOpcion: { count: async () => 0 },
    comboGrupo: {
      deleteMany: async () => { guardados = [] },
      create: async ({ data }: { data: typeof guardados[number] }) => { guardados.push(data); return data },
    },
    $transaction: async <T>(accion: (tx: Prisma.TransactionClient) => Promise<T>) => {
      const anterior = structuredClone(guardados)
      try { return await accion(doble as unknown as Prisma.TransactionClient) }
      catch (error) { guardados = anterior; throw error }
    },
  }
  const controlador = crearControladorProductos(doble as unknown as PrismaClient, async () => ({ user: { idUsuario: 1 } }))
  const definicion = { nombre: 'Bebidas', cantidad: 1, permiteCombinar: true, opciones: [{ idProducto: 11, idVariacion: null, recargo: 300, predeterminada: false }] }
  const editar = (parte: unknown) => controlador.editar(new Request('http://localhost/api/productos/gestion/20', {
    method: 'PATCH', headers: { 'content-type': 'application/json', origin: 'http://localhost' }, body: JSON.stringify({ combo: [parte] }),
  }), '20')
  const respuesta = await editar(definicion)
  assert.equal(respuesta.status, 200)
  assert.equal((await respuesta.json()).producto.gruposCombo[0].permiteCombinar, true)
  const antes = escrituras
  for (rol of ['supervisor', 'empleado']) assert.equal((await editar(definicion)).status, 403)
  assert.equal(escrituras, antes)
  rol = 'admin'
  assert.equal((await editar({ ...definicion, cantidad: 2 })).status, 400)
  assert.equal(guardados[0].permiteCombinar, true)
  const antigua = { nombre: definicion.nombre, cantidad: 1, opciones: definicion.opciones }
  assert.equal((await editar(antigua)).status, 200)
  assert.equal(guardados[0].permiteCombinar, false)
})
