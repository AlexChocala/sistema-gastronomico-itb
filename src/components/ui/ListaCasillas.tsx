'use client'

// Lista de casillas con "Marcar todos / Quitar todos". El detalle (ej. un precio) queda
// alineado a la derecha para compararlo de un vistazo.

import { Casilla } from '@/components/ui/Casilla'
import { claseBotonTexto } from '@/components/ui/estilos-formulario'

export type OpcionCasilla = { id: string; nombre: string; detalle?: string }

interface ListaCasillasProps {
  // Qué se está eligiendo ("Extras"), para lectores de pantalla.
  etiqueta: string
  opciones: OpcionCasilla[]
  elegidas: string[]
  onCambiar: (elegidas: string[]) => void
  deshabilitado?: boolean
}

export function ListaCasillas({ etiqueta, opciones, elegidas, onCambiar, deshabilitado = false }: ListaCasillasProps) {
  const todas = opciones.every((opcion) => elegidas.includes(opcion.id))

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{etiqueta}</legend>
      {opciones.length > 1 && (
        <button type="button" disabled={deshabilitado}
          onClick={() => onCambiar(todas ? [] : opciones.map((opcion) => opcion.id))}
          className={`${claseBotonTexto} self-end`}>
          {todas ? 'Quitar todos' : 'Marcar todos'}
        </button>
      )}
      <ul className="flex flex-col">
        {opciones.map((opcion) => (
          <li key={opcion.id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-sm transition-colors hover:bg-bg">
              <Casilla
                checked={elegidas.includes(opcion.id)}
                onChange={(evento) => onCambiar(
                  evento.target.checked ? [...elegidas, opcion.id] : elegidas.filter((id) => id !== opcion.id),
                )}
                disabled={deshabilitado}
              />
              <span className="min-w-0 flex-1 truncate">{opcion.nombre}</span>
              {opcion.detalle && <span className="shrink-0 text-muted tabular-nums">{opcion.detalle}</span>}
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}
