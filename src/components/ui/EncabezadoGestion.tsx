// Encabezado común de las pantallas de gestión (Productos, Categorías, Extras). Cada una
// llena los huecos que necesita: el que no se pasa, no ocupa lugar.

import type { ReactNode } from 'react'

export function EncabezadoGestion({ titulo, descripcion, descripcionSoloPc, acciones, vistas, buscador, filtros, children }: {
  titulo: string
  descripcion: string
  // Pantallas de uso diario: en celular se gana lugar sin la frase de ayuda.
  descripcionSoloPc?: boolean
  acciones?: ReactNode
  // Cambian qué lista se ve (Activas | Archivadas). Van antes del buscador.
  vistas?: ReactNode
  buscador?: ReactNode
  filtros?: ReactNode
  // Chips que van debajo del buscador.
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">{titulo}</h1>
          <p className={`mt-1 text-[0.9375rem] text-muted sm:text-sm ${descripcionSoloPc ? 'max-sm:hidden' : ''}`}>{descripcion}</p>
        </div>
        {/* En celular el botón principal va primero y a todo el ancho; los demás comparten fila. */}
        {acciones && <div className="flex flex-wrap items-start gap-2 max-sm:[&>.bg-brand]:order-first max-sm:[&>.bg-brand]:basis-full max-sm:[&>button]:flex-auto max-sm:[&>button]:whitespace-nowrap max-sm:[&>button:not(.bg-brand)]:px-3">{acciones}</div>}
      </header>

      {(vistas || buscador || filtros || children) && (
        <div className="flex flex-col gap-4 sm:gap-5">
          {vistas}
          {/* Buscador a la izquierda (es lo más usado) y selectores a la derecha, separados. */}
          {(buscador || filtros) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {buscador}
              {filtros && <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:w-full max-sm:flex-col max-sm:items-stretch">{filtros}</div>}
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  )
}
