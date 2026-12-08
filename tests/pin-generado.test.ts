import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estadoCambios, pinAlAzar, MAX_CAMBIOS_PIN } from '../src/lib/caja/pin'
import { pinValido } from '../src/lib/caja/pin-formato'

test('el PIN generado tiene siempre 4 números', () => {
  for (let i = 0; i < 500; i++) assert.equal(pinValido(pinAlAzar()), true)
})

test('sin cambios previos, la ventana arranca de cero', () => {
  const estado = estadoCambios(0, null)
  assert.equal(estado.usados, 0)
  assert.equal(estado.bloqueado, false)
})

test('con 5 cambios en la última hora queda bloqueado y dice cuánto falta', () => {
  const ahora = new Date('2026-12-07T15:30:00Z')
  const estado = estadoCambios(MAX_CAMBIOS_PIN, new Date('2026-12-07T15:00:00Z'), ahora)
  assert.equal(estado.bloqueado, true)
  assert.equal(estado.minutosRestantes, 30)
})

test('pasada la hora, la cuenta vuelve a cero', () => {
  const ahora = new Date('2026-12-07T16:01:00Z')
  const estado = estadoCambios(MAX_CAMBIOS_PIN, new Date('2026-12-07T15:00:00Z'), ahora)
  assert.equal(estado.bloqueado, false)
  assert.equal(estado.usados, 0)
})
