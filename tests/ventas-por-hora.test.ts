import assert from 'node:assert/strict'
import { test } from 'node:test'
import { horaPico, rangoConVentas, rangoDelDia, ventasPorHora } from '../src/lib/dashboard/ventas-por-hora'

// 21:00 UTC es 18:00 en Argentina (UTC-3).
const alas = (horaArgentina: number) => new Date(Date.UTC(2026, 11, 16, horaArgentina + 3, 30)).toISOString()

test('el rango va de la primera apertura al último cierre de hoy', () => {
  const franjas = [
    { diaSemana: 3, abreMin: 11 * 60, cierraMin: 14 * 60 },
    { diaSemana: 3, abreMin: 18 * 60, cierraMin: 24 * 60 },
    { diaSemana: 4, abreMin: 8 * 60, cierraMin: 12 * 60 },
  ]
  assert.deepEqual(rangoDelDia(franjas, 3), { desde: 11, hasta: 24 })
  // Cierra a las 23:00: el eje llega hasta las 23 hs.
  assert.deepEqual(rangoDelDia([{ diaSemana: 1, abreMin: 10 * 60, cierraMin: 23 * 60 }], 1), { desde: 10, hasta: 24 })
  assert.equal(rangoDelDia(franjas, 0), null)
})

test('lo que cierra pasada la medianoche se corta en las 24', () => {
  assert.deepEqual(rangoDelDia([{ diaSemana: 5, abreMin: 18 * 60, cierraMin: 26 * 60 }], 5), { desde: 18, hasta: 24 })
})

test('las ventas se suman en la hora de Argentina que les toca', () => {
  const rango = { desde: 18, hasta: 22 }
  const ventas = [
    { fecha: alas(18), total: 100 },
    { fecha: alas(18), total: 50 },
    { fecha: alas(20), total: 300 },
    { fecha: alas(23), total: 999 },
  ]
  assert.deepEqual(ventasPorHora(ventas, rango), [150, 0, 300, 0])
})

test('el pico es la hora con más ventas y no hay si no se vendió nada', () => {
  assert.equal(horaPico([150, 0, 300, 0], 18), 20)
  assert.equal(horaPico([0, 0, 0], 18), null)
})

test('con horario el rango no cambia; sin horario sale de las ventas', () => {
  assert.deepEqual(rangoConVentas({ desde: 18, hasta: 22 }, [16, 19]), { desde: 18, hasta: 22 })
  assert.deepEqual(rangoConVentas(null, [19, 21]), { desde: 19, hasta: 22 })
  assert.equal(rangoConVentas(null, []), null)
})
