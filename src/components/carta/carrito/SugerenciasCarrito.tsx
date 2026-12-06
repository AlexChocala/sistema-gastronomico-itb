'use client'

// Sugerencias del carrito. Sin nada para elegir, se agregan con un toque; con opciones o
// extras se abre la misma ventana de la carta. Nada llega marcado ni se agrega solo.

import { useState } from 'react'
import { Plus } from '@/components/icons'
import { FotoProducto } from '@/components/carta/compartidos/FotoProducto'
import { ModalProducto } from '@/components/carta/menu/ModalProducto'
import type { EleccionProducto } from '@/lib/pedidos/carrito'
import { elegirSugerencias, tituloSugerencias, type Sugerencia } from '@/lib/pedidos/sugerencias-carrito'
import { formatearPrecio } from '@/lib/utils/precio'

export function SugerenciasCarrito({ candidatos, idsEnCarrito, onAgregar }: {
  candidatos: Sugerencia[]
  idsEnCarrito: number[]
  onAgregar: (sugerencia: Sugerencia, eleccion: EleccionProducto) => void
}) {
  const [eligiendo, setEligiendo] = useState<Sugerencia | null>(null)
  const sugerencias = elegirSugerencias(candidatos, idsEnCarrito)

  function tocar(sugerencia: Sugerencia) {
    const { variaciones, extras } = sugerencia.producto
    if (variaciones.length > 1 || extras.length > 0 || (sugerencia.producto.combo?.length ?? 0) > 0) setEligiendo(sugerencia)
    else onAgregar(sugerencia, { idVariacion: variaciones[0]?.idVariacion ?? null, extras: [], cantidad: 1 })
  }

  return (
    <>
      {sugerencias.length > 0 && (
        <section aria-labelledby="titulo-sugerencias" className="flex flex-col gap-1 rounded-3xl bg-surface p-4 shadow-sm">
          <h2 id="titulo-sugerencias" className="font-semibold">{tituloSugerencias(sugerencias)}</h2>
          <ul className="divide-y divide-border/60">
            {sugerencias.map((sugerencia) => {
              const { producto, categoria } = sugerencia
              const precio = producto.precio + (producto.variaciones[0]?.precioAdicional ?? 0)
              return (
                <li key={producto.idProducto} className="flex items-center gap-3 py-3">
                  <FotoProducto nombre={producto.nombre} categoria={categoria} imagenUrl={producto.imagenUrl} className="size-14 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug break-words">{producto.nombre}</p>
                    <p className="text-sm font-semibold text-accent tabular-nums">{formatearPrecio(precio)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => tocar(sugerencia)}
                    aria-label={`Agregar ${producto.nombre}`}
                    className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent-soft text-accent transition-colors hover:bg-brand hover:text-on-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Plus className="size-5" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {eligiendo && (
        <ModalProducto
          key={eligiendo.producto.idProducto}
          producto={eligiendo.producto}
          categoria={eligiendo.categoria}
          onAgregar={(eleccion) => onAgregar(eligiendo, eleccion)}
          onCerrar={() => setEligiendo(null)}
        />
      )}
    </>
  )
}
