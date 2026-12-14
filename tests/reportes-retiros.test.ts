import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { consultarRetirosReporte } from '../src/lib/reportes/consultas'
import { buscarRetiros } from '../src/lib/reportes/buscar-retiros'
import { SECCIONES, tablasDeSeccion } from '../src/lib/reportes/secciones'
import { generarDatosDeEjemplo } from '../src/lib/reportes/datos-de-ejemplo'
import type { FiltrosReportes, RetiroReporte } from '../src/lib/reportes/tipos'

const filtros: FiltrosReportes = { desde: '2026-12-10', hasta: '2026-12-10', sucursal: 1, agrupacion: 'dia' }
const retiros: RetiroReporte[] = [
  { idRetiro: 1, idTurno: 1, idCaja: 1, idUsuario: 7, fecha: '2026-12-10T15:00', caja: 'Caja 1', sucursal: 'Avellaneda', responsable: 'Nicolás Otero', motivo: 'Pago a proveedor', monto: 3000 },
  { idRetiro: 2, idTurno: 2, idCaja: 2, idUsuario: 8, fecha: '2026-12-10T16:00', caja: 'Caja 2', sucursal: 'Palermo', responsable: 'Alex Chocala', motivo: 'Compra de hielo', monto: 1500 },
]

test('los retiros se consultan por su fecha y sucursal aunque su apertura sea anterior', async () => {
  const db = { retiroCaja: { findMany: async ({ where }: { where: { fecha: { gte: Date; lt: Date }; turno?: unknown } }) => {
    assert.equal(where.fecha.gte.toISOString(), '2026-12-10T03:00:00.000Z')
    assert.equal(where.fecha.lt.toISOString(), '2026-12-11T03:00:00.000Z')
    assert.deepEqual(where.turno, { caja: { idSucursal: 1 } })
    return [{ idRetiro: 1, idTurno: 1, idUsuario: 7, monto: 3000, motivo: 'Pago a proveedor', fecha: new Date('2026-12-10T18:00:00Z'),
      usuario: { nombre: 'Nicolás', apellido: 'Otero' }, turno: { caja: { idCaja: 1, nombre: 'Caja 1', sucursal: { nombre: 'Avellaneda' } } } }]
  } } } as unknown as Pick<PrismaClient, 'retiroCaja'>
  assert.deepEqual(await consultarRetirosReporte(filtros, db), [retiros[0]])
})

test('la búsqueda combina responsable y palabras sin distinguir tildes', () => {
  assert.deepEqual(buscarRetiros(retiros, 'nicolas PROVEEDOR'), [retiros[0]])
  assert.deepEqual(buscarRetiros(retiros, '', 8), [retiros[1]])
  assert.deepEqual(buscarRetiros(retiros, 'hielo', 7), [])
  assert.equal(buscarRetiros(retiros, '').length, 2)
})

test('las exportaciones de Caja separan aperturas y retiros, incluso sin ventas ni aperturas en el rango', () => {
  const datos = generarDatosDeEjemplo(filtros)
  datos.turnos = []; datos.retiros = retiros
  const caja = SECCIONES.find(s => s.id === 'caja')!
  assert.deepEqual(caja.tablas, ['turnos', 'retiros'])
  const tablas = tablasDeSeccion(caja, { ...datos, retiros: buscarRetiros(retiros, '', 7) }, 'dia')
  assert.equal(tablas.length, 1)
  assert.equal(tablas[0].pestana.id, 'retiros')
  assert.equal(tablas[0].filas.length, 1)
  assert.equal(tablas[0].filas[0].at(-1), 3000)
})
