'use client'

// Extras agotados de la sucursal activa, para la pantalla de Extras.

import { useEffect, useState } from 'react'
import type { ExtraAgotado } from './extras-sucursal'

type Respuesta = { agotados: ExtraAgotado[]; idProductos: number[] }

const URL = '/api/productos/extras/agotados'

async function pedir(opciones?: RequestInit): Promise<Respuesta> {
  const respuesta = await fetch(URL, { cache: 'no-store', ...opciones })
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok || !datos) throw new Error(datos?.error ?? 'No se pudo consultar lo agotado en la sucursal.')
  return datos as Respuesta
}

// `idSucursal` hace que se vuelva a consultar cuando el administrador cambia de sucursal.
export function useExtrasAgotados(idSucursal: number | null, onError: (mensaje: string) => void) {
  const [datos, setDatos] = useState<(Respuesta & { idSucursal: number }) | null>(null)

  useEffect(() => {
    if (idSucursal === null) return
    let activo = true
    pedir()
      .then((respuesta) => activo && setDatos({ ...respuesta, idSucursal }))
      .catch((error: Error) => activo && onError(error.message))
    return () => { activo = false }
  }, [idSucursal, onError])

  async function marcar(marca: ExtraAgotado & { agotado: boolean }) {
    if (idSucursal === null) return
    try {
      const respuesta = await pedir({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(marca) })
      setDatos({ ...respuesta, idSucursal })
    } catch (error) {
      onError((error as Error).message)
    }
  }

  // Lo de otra sucursal no se muestra mientras llega lo de la nueva.
  const vigente = datos?.idSucursal === idSucursal ? datos : null
  return { cargado: vigente !== null, agotados: vigente?.agotados ?? [], idProductos: vigente?.idProductos ?? [], marcar }
}
