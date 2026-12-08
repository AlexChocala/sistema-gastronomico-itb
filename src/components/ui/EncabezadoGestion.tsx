// Encabezado común de las pantallas de gestión (Productos, Categorías, Extras). Cada una
// llena los huecos que necesita: el que no se pasa, no ocupa lugar.

import type { ReactNode } from 'react'

export function EncabezadoGestion({ titulo, descripcion, acciones, buscador, filtros, children }: {
  titulo: string
  descripcion: string
  acciones?: ReactNode
  buscador?: ReactNode
  filtros?: ReactNode
  // Pestañas o chips que van debajo del buscador.
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">{titulo}</h1>
          <p className="mt-1 text-sm text-muted">{descripcion}</p>
        </div>
        {acciones && <div className="flex flex-wrap items-start gap-2">{acciones}</div>}
      </header>

      {(buscador || filtros || children) && (
        <div className="flex flex-col gap-5">
          {/* Buscador a la izquierda (es lo más usado) y selectores a la derecha, separados. */}
          {(buscador || filtros) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {buscador}
              {filtros && <div className="ml-auto flex flex-wrap items-center gap-2">{filtros}</div>}
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  )
}
