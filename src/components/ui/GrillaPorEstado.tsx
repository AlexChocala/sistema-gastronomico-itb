// Grilla de tarjetas que deja lo desactivado aparte, abajo y con su título, para que no se
// mezcle con lo que se usa todos los días.

import { Fragment, type ReactNode } from 'react'

export function GrillaPorEstado<T>({ elementos, activo, clave, tituloInactivos, children }: {
  elementos: T[]
  activo: (elemento: T) => boolean
  clave: (elemento: T) => number
  tituloInactivos: string
  children: (elemento: T) => ReactNode
}) {
  const grupos = [
    { titulo: null, lista: elementos.filter(activo) },
    { titulo: tituloInactivos, lista: elementos.filter((elemento) => !activo(elemento)) },
  ]
  return grupos.filter((grupo) => grupo.lista.length > 0).map((grupo) => (
    <div key={grupo.titulo ?? ''} className="flex flex-col gap-3">
      {grupo.titulo && <h2 className="mt-2 text-sm font-semibold text-muted">{grupo.titulo} ({grupo.lista.length})</h2>}
      <div className="grid-cards [--card-min:15rem]">
        {grupo.lista.map((elemento) => <Fragment key={clave(elemento)}>{children(elemento)}</Fragment>)}
      </div>
    </div>
  ))
}
