'use client'

// Aclaración de un producto dentro de su ventana, igual en la carta y en Caja. Es una sola
// fila ("Agregar aclaración") hasta que se toca; ahí aparece el campo con su contador.

import { useId, useState } from 'react'
import { Plus } from '@/components/icons'
import { MAX_ACLARACION_ITEM } from '@/lib/pedidos/pedidos-validacion'
import { ejemploAclaracion } from '@/lib/productos/sugerencias-categorias'

export function CampoAclaracion({ categoria, valor, onCambiar }: {
  categoria: string
  valor: string
  onCambiar: (texto: string) => void
}) {
  const id = useId()
  // Si ya venía escrita (al editar), no se abre el teclado solo.
  const [yaEscrita] = useState(Boolean(valor))
  const [abierta, setAbierta] = useState(yaEscrita)

  if (!abierta) {
    return (
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="flex min-h-14 w-full shrink-0 cursor-pointer items-center gap-3 rounded-2xl border border-border px-4 text-left text-accent focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Plus className="size-5 shrink-0" aria-hidden="true" />
        Agregar aclaración
      </button>
    )
  }

  return (
    // shrink-0: en una columna con scroll no debe aplastar el campo.
    <div className="flex shrink-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">Aclaración (opcional)</label>
      <input
        id={id}
        type="text"
        value={valor}
        // Aparece recién al tocar el botón: ahí se quiere escribir.
        autoFocus={!yaEscrita}
        onChange={(evento) => onCambiar(evento.target.value)}
        maxLength={MAX_ACLARACION_ITEM}
        placeholder={`Ej: ${ejemploAclaracion(categoria)}`}
        autoComplete="off"
        aria-describedby={`${id}-ayuda`}
        className="w-full rounded-full border border-border bg-surface px-4 py-2.5 text-base outline-none focus:border-accent"
      />
      <p id={`${id}-ayuda`} className="flex justify-between gap-3 text-xs font-normal text-muted">
        {/* Lo que se cobra se elige en Extras: acá no se piden agregados. */}
        <span>No cambia el precio.</span>
        <span className="tabular-nums">{valor.length}/{MAX_ACLARACION_ITEM}</span>
      </p>
    </div>
  )
}
