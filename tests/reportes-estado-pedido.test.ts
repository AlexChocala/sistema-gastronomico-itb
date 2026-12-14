import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'
import ts from 'typescript'
import { nombreOpcion } from '../src/lib/combos/combos-reglas'
import { ESTADOS_PEDIDO } from '../src/lib/pedidos/pedidos-estados'
import { PESTANAS, estaVacia } from '../src/lib/reportes/pestanas'
import { buscarPedidos } from '../src/lib/reportes/buscar-pedidos'
import { empleadosDe, pedidosDeEmpleado, resumenDeEmpleado, textoCambios, textoCobradoPor } from '../src/lib/reportes/participacion'
import { generarDatosDeEjemplo } from '../src/lib/reportes/datos-de-ejemplo'
import type { FiltrosReportes } from '../src/lib/reportes/tipos'
import type * as Consultas from '../src/lib/reportes/consultas'

type Pedido = Parameters<typeof Consultas.calcularReportes>[1][number]
const filtros: FiltrosReportes = { desde: '2026-10-26', hasta: '2026-10-26', sucursal: 1, agrupacion: 'dia' }
function pedido(estadoPedido: string, idPedido = 1, estadoPago = 'pagado'): Pedido {
  return {
    idPedido, idSucursal: 1, fecha: new Date('2026-10-26T15:00:00Z'), origenPedido: 'mostrador',
    estadoPedido, estadoPago, metodoPago: 'efectivo', subtotal: 1000, recargoDelivery: 0, total: 1000,
    eventos: [], cliente: { nombre: 'Juan', apellido: null },
    sucursal: { nombre: 'Avellaneda' }, tipoEntrega: { nombre: 'retiro' },
    detalles: [{ idProducto: 1, cantidad: 1, subtotal: 1000, producto: { nombre: 'Hamburguesa' }, componentes: [] }],
    pagos: [{ metodo: 'efectivo', monto: 1000, usuario: null }],
  }
}

// Módulo real con una base simulada: ninguna prueba lee .env ni consulta Supabase.
function consultas(pedidos: Pedido[] = []) {
  const salida: typeof Consultas = {} as typeof Consultas
  const fuente = readFileSync('src/lib/reportes/consultas.ts', 'utf8')
  const codigo = ts.transpileModule(fuente, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const dependencias: Record<string, unknown> = {
    '@/lib/pedidos/pedidos-estados': { ESTADOS_PEDIDO },
    '@/lib/combos/combos-reglas': { nombreOpcion },
    '@/lib/db/prisma': { prisma: {
      sucursal: { findMany: async () => [{ idSucursal: 1, nombre: 'Avellaneda' }] },
      turnoCaja: { findMany: async () => [] },
      retiroCaja: { findMany: async () => [] },
      pedido: { findMany: async ({ select, where }: { select: Record<string, boolean>; where: Record<string, unknown> }) => {
        assert.equal(select.estadoPedido, true)
        assert.equal('estadoPedido' in where, false, 'No debe filtrar solo entregados')
        assert.equal('estadoPago' in where, false, 'El detalle conserva los pendientes')
        return pedidos
      } },
    } },
  }
  runInNewContext(codigo, { exports: salida, require: (nombre: string) => {
    assert.ok(nombre in dependencias, `Dependencia inesperada: ${nombre}`)
    return dependencias[nombre]
  } })
  return salida
}

test('consulta el estado guardado y lo incluye en las filas y el JSON del reporte', async () => {
  const datos = await consultas([pedido('en_preparacion')]).consultarReportes(filtros)
  assert.equal(datos.pedidos[0].estadoPedido, 'en_preparacion')
  assert.equal(JSON.parse(JSON.stringify(datos)).pedidos[0].estadoPedido, 'en_preparacion')
})

test('representa todos los estados con nombres legibles en la tabla compartida por pantalla y exportaciones', () => {
  const datos = consultas().calcularReportes(filtros, ESTADOS_PEDIDO.map((estado, i) => pedido(estado, i + 1, estado === 'pendiente_pago' ? 'pendiente_verificacion' : 'pagado')), [{ idSucursal: 1, nombre: 'Avellaneda' }])
  const detalle = PESTANAS.find(p => p.id === 'pedidos')!
  const columna = detalle.columnas.findIndex(c => c.titulo === 'Estado del pedido')
  assert.ok(columna >= 0)
  const filas = detalle.filas(datos, 'dia')
  assert.ok(filas.every(f => f.length === detalle.columnas.length))
  assert.deepEqual(Array.from(filas, f => f[columna]).sort(), ['Pendiente de pago', 'Recibido', 'En preparación', 'Listo', 'Enviado', 'Entregado', 'Cancelado'].sort())
  assert.equal(datos.pedidos.length, 7)
})

test('un pagado en preparación suma como venta; un pendiente permanece visible y no suma', () => {
  const { calcularReportes } = consultas()
  const datos = calcularReportes(filtros, [pedido('en_preparacion'), pedido('pendiente_pago', 2, 'pendiente_verificacion')], [{ idSucursal: 1, nombre: 'Avellaneda' }])
  assert.equal(datos.pedidos.length, 2)
  assert.equal(datos.resumen.totalVendido, 1000)
  assert.equal(datos.resumen.cantidadPedidos, 1)
  assert.equal(datos.pedidos.find(p => p.idPedido === 1)?.vendido, true)
  assert.equal(datos.pedidos.find(p => p.idPedido === 2)?.vendido, false)
  const entregados = calcularReportes(filtros, [pedido('entregado'), pedido('pendiente_pago', 2, 'pendiente_verificacion')], [{ idSucursal: 1, nombre: 'Avellaneda' }])
  assert.equal(entregados.resumen.totalVendido, datos.resumen.totalVendido)
})

test('no inventa un estado ante datos incompatibles y los ejemplos incluyen estados válidos', () => {
  const { calcularReportes } = consultas()
  assert.throws(() => calcularReportes(filtros, [pedido('desconocido')], []), /incompatibles/)
  const ejemplo = generarDatosDeEjemplo(filtros)
  assert.ok(ejemplo.pedidos.length > 0)
  assert.ok(ejemplo.pedidos.every(p => ESTADOS_PEDIDO.includes(p.estadoPedido)))
})

test('quién cobró, canceló o modificó cada pedido, y el filtro por empleado', () => {
  const ana = { idUsuario: 1, nombre: 'Ana', apellido: 'Pérez' }
  const luis = { idUsuario: 2, nombre: 'Luis', apellido: 'Gómez' }
  const online: Pedido = {
    ...pedido('entregado', 2), origenPedido: 'online',
    // Pago dividido: la misma persona aparece una sola vez.
    pagos: [{ metodo: 'efectivo', monto: 600, usuario: luis }, { metodo: 'transferencia', monto: 400, usuario: luis }],
    eventos: [{ tipo: 'modificacion', motivo: null, usuario: ana }],
  }
  const cancelado: Pedido = { ...pedido('cancelado', 3, 'pendiente'), pagos: [], eventos: [{ tipo: 'cancelacion', motivo: 'Sin stock', usuario: luis }] }
  const datos = consultas().calcularReportes(filtros, [pedido('entregado', 1), online, cancelado], [{ idSucursal: 1, nombre: 'Avellaneda' }])
  // El módulo corre en otro contexto: se copia para comparar con arreglos de este.
  const pedidos: typeof datos.pedidos = JSON.parse(JSON.stringify(datos.pedidos))
  const buscar = (id: number) => pedidos.find((p) => p.idPedido === id)!

  assert.equal(textoCobradoPor(buscar(2)), 'Luis Gómez')
  assert.equal(textoCambios(buscar(2)), 'Modificó Ana Pérez')
  assert.equal(textoCambios(buscar(3)), 'Canceló Luis Gómez: Sin stock')
  assert.equal(textoCobradoPor(buscar(3)), '-')
  assert.equal(textoCobradoPor(buscar(1)), 'Sin registro')
  assert.deepEqual(empleadosDe(pedidos).map((p) => p.nombre), ['Ana Pérez', 'Luis Gómez'])
  assert.deepEqual(pedidosDeEmpleado(pedidos, 2).map((p) => p.idPedido).sort(), [2, 3])
  assert.equal(resumenDeEmpleado(pedidosDeEmpleado(pedidos, 1), 1), 'Cobró 0 · Canceló 0 · Modificó 1')
  assert.deepEqual(buscarPedidos(pedidos, 'gomez').map((p) => p.idPedido).sort(), [2, 3])

  const homonimos = [7, 8].map((idUsuario) => ({ ...buscar(1), cobradoPor: [{ idUsuario, nombre: 'Ana Pérez' }] }))
  assert.deepEqual(empleadosDe(homonimos).map((p) => p.nombre), ['Ana Pérez (usuario 7)', 'Ana Pérez (usuario 8)'])
})

test('dentro de los combos: unidades por combos vendidos, sin pendientes y sin aclarar "Unidad"', () => {
  const sabor = (idProducto: number, nombre: string, cantidad: number) =>
    ({ idProducto, idVariacion: idProducto, cantidad, producto: { nombre }, variacion: { nombre: 'Unidad' } })
  const docena = (idPedido: number, estadoPago = 'pagado'): Pedido => ({
    ...pedido('entregado', idPedido, estadoPago),
    detalles: [{ idProducto: 9, cantidad: 2, subtotal: 1000, producto: { nombre: 'Docena' }, componentes: [sabor(1, 'Carne', 4), sabor(2, 'Humita', 8)] }],
  })
  const datos = consultas().calcularReportes(filtros, [docena(1), docena(2), docena(3, 'pendiente')], [])
  const combos = PESTANAS.find((p) => p.id === 'combos')!
  assert.deepEqual(JSON.parse(JSON.stringify(combos.filas(datos, 'dia'))), [['Docena', 'Humita', 32], ['Docena', 'Carne', 16]])
  assert.equal(estaVacia('combos', datos), false)
})

test('una caja abierta sin ventas se muestra en Cajas y turnos', () => {
  const sinVentas = { ...consultas().calcularReportes(filtros, [], []), turnos: [{
    idTurno: 1, caja: 'Caja 1', sucursal: 'Avellaneda', abrio: 'Ana Pérez', cerro: 'Luis Gómez', cerroOtraPersona: true,
    apertura: '2026-10-26T09:00', cierre: '2026-10-26T18:00', montoInicial: 0, efectivoCobrado: 0, transferenciaCobrada: 0,
    efectivoEsperado: 0, efectivoContado: 0, diferencia: 0,
  }] }
  assert.equal(estaVacia('turnos', sinVentas), false)
  assert.equal(estaVacia('periodo', sinVentas), true)
  const turnos = PESTANAS.find((p) => p.id === 'turnos')!
  const [fila] = turnos.filas(sinVentas, 'dia')
  assert.equal(fila.length, turnos.columnas.length)
  assert.equal(fila[turnos.columnas.findIndex((c) => c.titulo === '¿Cerró quien abrió?')], 'No, otra persona')
})
