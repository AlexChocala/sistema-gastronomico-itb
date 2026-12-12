import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { pinValido } from './pin-formato'

function clave(secreto: string) {
  if (!secreto) throw new Error('Falta la clave del servidor.')
  return createHash('sha256').update('mise:consulta-pin:v1\0').update(secreto).digest()
}

// El PIN se cifra con autenticación y queda vinculado a su usuario. Nunca se guarda
// ni en texto plano ni junto a la clave que permite descifrarlo.
export function cifrarPin(pin: string, idUsuario: number, secreto: string) {
  if (!pinValido(pin)) throw new Error('PIN inválido.')
  const iv = randomBytes(12)
  const cifrador = createCipheriv('aes-256-gcm', clave(secreto), iv)
  cifrador.setAAD(Buffer.from(`usuario:${idUsuario}`))
  const cifrado = Buffer.concat([cifrador.update(pin, 'utf8'), cifrador.final()])
  return ['v1', iv.toString('base64url'), cifrador.getAuthTag().toString('base64url'), cifrado.toString('base64url')].join('.')
}

export function descifrarPin(valor: string, idUsuario: number, secreto: string) {
  const partes = valor.split('.')
  if (partes.length !== 4 || partes[0] !== 'v1' || partes.slice(1).some(p => !/^[A-Za-z0-9_-]+$/.test(p))) throw new Error('PIN cifrado inválido.')
  const [, ivTexto, tagTexto, contenido] = partes
  const iv = Buffer.from(ivTexto, 'base64url'), tag = Buffer.from(tagTexto, 'base64url'), cifrado = Buffer.from(contenido, 'base64url')
  if (iv.length !== 12 || tag.length !== 16 || cifrado.length !== 4) throw new Error('PIN cifrado inválido.')
  const descifrador = createDecipheriv('aes-256-gcm', clave(secreto), iv)
  descifrador.setAAD(Buffer.from(`usuario:${idUsuario}`))
  descifrador.setAuthTag(tag)
  const pin = Buffer.concat([descifrador.update(cifrado), descifrador.final()]).toString('utf8')
  if (!pinValido(pin)) throw new Error('PIN cifrado inválido.')
  return pin
}
