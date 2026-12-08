'use client'

// Si la persona con sesión cobra sin PIN (administrador en modo emprendedor). Mientras no se
// sabe, se pide el PIN como siempre: si el servidor no lo necesita, lo ignora.

import { useEffect, useState } from 'react'

let enCurso: Promise<boolean> | null = null

function consultar() {
  enCurso ??= fetch('/api/negocio/modo', { cache: 'no-store' })
    .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
    .then((datos) => datos?.cobraSinPin === true)
    .catch(() => false)
    .finally(() => { setTimeout(() => { enCurso = null }, 30_000) })
  return enCurso
}

// Después de cambiar el modo en Configuración, para no esperar a que venza la consulta guardada.
export function olvidarCobroSinPin() {
  enCurso = null
}

export function useCobroSinPin() {
  const [sinPin, setSinPin] = useState(false)
  useEffect(() => {
    let vigente = true
    consultar().then((valor) => { if (vigente) setSinPin(valor) })
    return () => { vigente = false }
  }, [])
  return sinPin
}
