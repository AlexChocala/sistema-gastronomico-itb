import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cifrarPin, descifrarPin } from '../src/lib/caja/pin-cifrado'

const clave = 'clave-ficticia-exclusiva-de-las-pruebas'

test('la consulta del PIN conserva cuatro números, incluidos los ceros iniciales', () => {
  for (const pin of ['0000', '0012', '1234', '9999']) {
    const cifrado = cifrarPin(pin, 7, clave)
    assert.notEqual(cifrado, pin)
    assert.equal(descifrarPin(cifrado, 7, clave), pin)
  }
})

test('cada copia del mismo PIN usa un cifrado diferente', () => {
  assert.notEqual(cifrarPin('1234', 7, clave), cifrarPin('1234', 7, clave))
})

test('un PIN cifrado de otra persona o con otra clave no se puede consultar', () => {
  const cifrado = cifrarPin('0012', 7, clave)
  assert.throws(() => descifrarPin(cifrado, 8, clave))
  assert.throws(() => descifrarPin(cifrado, 7, 'otra-clave-ficticia'))
})

test('modificar el contenido o la etiqueta del cifrado impide recuperar el PIN', () => {
  const cifrado = cifrarPin('0012', 7, clave)
  for (const indice of [1, 2, 3]) {
    const partes = cifrado.split('.')
    partes[indice] = (partes[indice][0] === 'A' ? 'B' : 'A') + partes[indice].slice(1)
    assert.throws(() => descifrarPin(partes.join('.'), 7, clave))
  }
})

test('rechaza formatos inválidos, PIN incorrecto y ausencia de clave', () => {
  for (const texto of ['', 'v2.a.b.c', 'v1.a.b.c', 'v1.!.b.c', 'texto largo']) assert.throws(() => descifrarPin(texto, 7, clave))
  for (const pin of ['', '123', '12345', 'abcd']) assert.throws(() => cifrarPin(pin, 7, clave))
  assert.throws(() => cifrarPin('1234', 7, ''))
})
