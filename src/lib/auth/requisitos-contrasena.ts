// Reglas de una contraseña que se está eligiendo. Una sola definición: la usan la lista en
// vivo de las pantallas y la validación del servidor, así no se pueden desincronizar.
// Sin dependencias de servidor.

export const MIN_CONTRASENA = 8

export const REQUISITOS_CONTRASENA = [
  { id: 'largo', texto: `${MIN_CONTRASENA} caracteres o más`, cumple: (valor: string) => valor.length >= MIN_CONTRASENA },
  { id: 'letra', texto: 'Una letra', cumple: (valor: string) => /\p{L}/u.test(valor) },
  { id: 'numero', texto: 'Un número', cumple: (valor: string) => /\d/.test(valor) },
  { id: 'simbolo', texto: 'Un símbolo (!@#$)', cumple: (valor: string) => /[^\p{L}\d\s]/u.test(valor) },
] as const

export function contrasenaValida(valor: string) {
  return REQUISITOS_CONTRASENA.every((requisito) => requisito.cumple(valor))
}

export const MENSAJE_CONTRASENA = `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres, una letra, un número y un símbolo.`
