'use client'

// Aclaración de un producto en un pedido que arma el personal (Caja y "Agregar al pedido").
// Arranca como un link chico para no ocupar lugar; el campo aparece recién al tocarlo y
// se vuelve a cerrar si queda vacío.

import { useState } from 'react'
import { Plus } from '@/components/icons'
import { MAX_ACLARACION_ITEM } from '@/lib/pedidos/pedidos-validacion'
import { ejemploAclaracion } from '@/lib/productos/sugerencias-categorias'

export function AclaracionLinea({ producto, categoria, valor, onCambiar }: {
  producto: string
  categoria: string
  valor: string
  onCambiar: (texto: string) => void
}) {
  const [abierta, setAbierta] = useState(false)

  if (!abierta && !valor) {
    return (
      <button
        type="button"
        onClick={() => setAbierta(true)}
        aria-label={`Agregar una aclaración a ${producto}`}
        className="inline-flex min-h-8 cursor-pointer items-center gap-1 self-start text-sm text-accent hover:underline"
      >
        <Plus className="size-3.5" aria-hidden="true" />
        Aclaración
      </button>
    )
  }

  return (
    <input
      type="text"
      value={valor}
      // Enfoca solo cuando se acaba de abrir, no al volver a mostrar la lista.
      autoFocus={abierta}
      onChange={(evento) => onCambiar(evento.target.value)}
      // Así, si se borra todo mientras se escribe, el campo no vuelve a ser un link.
      onFocus={() => setAbierta(true)}
      onBlur={() => {
        if (!valor.trim()) {
          onCambiar('')
          setAbierta(false)
        }
      }}
      maxLength={MAX_ACLARACION_ITEM}
      placeholder={`Ej: ${ejemploAclaracion(categoria)}`}
      aria-label={`Aclaración para ${producto}`}
      autoComplete="off"
      className="w-full rounded-full border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
    />
  )
}
