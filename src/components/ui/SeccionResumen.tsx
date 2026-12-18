'use client'

// Fila de formulario que muestra solo lo que está elegido y se abre para cambiarlo. Para
// opciones con un valor por defecto que casi nunca se tocan (extras, sucursales).

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { claseBotonTexto } from '@/components/ui/estilos-formulario'

interface SeccionResumenProps {
  titulo: string
  resumen: string
  // Resalta el resumen cuando falta completar algo.
  invalido?: boolean
  abierta: boolean
  onAlternar: () => void
  children: ReactNode
}

export function SeccionResumen({ titulo, resumen, invalido = false, abierta, onAlternar, children }: SeccionResumenProps) {
  const idContenido = useId()
  const seccion = useRef<HTMLElement>(null)

  // Suelen estar al final del formulario: al abrir, lo que se despliega queda a la vista.
  // Se mueve solo el contenedor con scroll más cercano. scrollIntoView también desplaza al
  // <dialog> (overflow: hidden) y el modal se sube entero, tapando el título.
  useEffect(() => {
    const el = seccion.current
    if (!abierta || !el) return
    let contenedor: HTMLElement | null = el.parentElement
    while (contenedor && !/(auto|scroll)/.test(getComputedStyle(contenedor).overflowY)) contenedor = contenedor.parentElement
    if (!contenedor) return
    const desplazamiento = el.getBoundingClientRect().top - contenedor.getBoundingClientRect().top
    contenedor.scrollTo({ top: contenedor.scrollTop + desplazamiento, behavior: 'smooth' })
  }, [abierta])

  return (
    <section ref={seccion} className="flex flex-col gap-3 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-sm">{titulo}</h3>
          <p className={`text-sm ${invalido ? 'text-danger' : 'text-muted'}`}>{resumen}</p>
        </div>
        {/* Con el mouse no toma el foco (así no queda recuadrado); con teclado, sí. */}
        <button type="button" onClick={onAlternar} aria-expanded={abierta} aria-controls={idContenido}
          onMouseDown={(evento) => evento.preventDefault()}
          aria-label={`${abierta ? 'Cerrar' : 'Editar'} ${titulo}`}
          className={`${claseBotonTexto} shrink-0 py-2`}>
          {abierta ? 'Listo' : 'Editar'}
        </button>
      </div>
      <div id={idContenido} hidden={!abierta}>
        {abierta && <div className="flex flex-col gap-3">{children}</div>}
      </div>
    </section>
  )
}
