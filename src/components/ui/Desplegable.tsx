'use client'

// Desplegable propio (no un <select>) para que la lista tenga el estilo del sistema:
// botón en forma de pastilla con ícono y lista con la opción elegida tildada. Por eso
// maneja el teclado a mano: flechas, Enter/Espacio, Inicio/Fin, Escape y Tab.

import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, Plus, type LucideIcon } from '@/components/icons'
import { useCerrarAlSalir } from '@/lib/utils/useCerrarAlSalir'

// `icono` reemplaza al del desplegable en esa opción (ej. un ícono por categoría).
export type OpcionDesplegable<T> = { valor: T; texto: string; icono?: LucideIcon }

interface DesplegableProps<T extends string | number> {
  // Qué se elige ("Sucursal"): arma los textos para lectores de pantalla.
  etiqueta: string
  icono: LucideIcon
  opciones: OpcionDesplegable<T>[]
  valor: T | null
  onElegir: (valor: T) => void
  // Texto del botón cuando no hay nada elegido.
  textoVacio: string
  deshabilitado?: boolean
  // Mientras se aplica la elección (ej. el servidor cambia la sucursal).
  ocupado?: boolean
  // Última fila de la lista para crear algo que no está ("Nueva categoría").
  accion?: { texto: string; onElegir: () => void }
}

export function Desplegable<T extends string | number>({
  etiqueta, icono, opciones, valor, onElegir, textoVacio, deshabilitado = false, ocupado = false, accion,
}: DesplegableProps<T>) {
  const [abierto, setAbierto] = useState(false)
  const [resaltada, setResaltada] = useState(0)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const prefijoId = useId()
  useCerrarAlSalir(abierto, setAbierto, contenedor, boton)

  const opcionElegida = opciones.find((opcion) => opcion.valor === valor)
  const textoElegido = opcionElegida?.texto ?? textoVacio
  const IconoBoton = opcionElegida?.icono ?? icono
  // La acción es una fila más para el teclado, después de las opciones.
  const ultima = accion ? opciones.length : opciones.length - 1

  function abrir() {
    setResaltada(Math.max(0, opciones.findIndex((opcion) => opcion.valor === valor)))
    setAbierto(true)
    requestAnimationFrame(() => lista.current?.focus())
  }

  function elegir(indice: number) {
    setAbierto(false)
    boton.current?.focus()
    const opcion = opciones[indice]
    if (!opcion) accion?.onElegir()
    else if (opcion.valor !== valor) onElegir(opcion.valor)
  }

  // Con el teclado, la fila resaltada se mantiene a la vista si la lista tiene scroll.
  function resaltar(indice: number) {
    setResaltada(indice)
    document.getElementById(`${prefijoId}-${indice}`)?.scrollIntoView({ block: 'nearest' })
  }

  function alPresionarTecla(evento: KeyboardEvent<HTMLUListElement>) {
    const destinos: Record<string, number> = {
      ArrowDown: Math.min(resaltada + 1, ultima),
      ArrowUp: Math.max(resaltada - 1, 0),
      Home: 0,
      End: ultima,
    }
    if (evento.key in destinos) {
      evento.preventDefault()
      resaltar(destinos[evento.key])
    } else if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault()
      elegir(resaltada)
    } else if (evento.key === 'Tab') {
      setAbierto(false)
    }
  }

  const claseFila = (indice: number) =>
    `flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 transition-colors sm:py-2 sm:text-sm ${indice === resaltada ? 'bg-surface-muted' : ''}`

  return (
    <div ref={contenedor} className="relative">
      <button
        ref={boton}
        type="button"
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={(evento) => {
          if (evento.key === 'ArrowDown' && !abierto) {
            evento.preventDefault()
            abrir()
          }
        }}
        disabled={deshabilitado || ocupado}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={`${etiqueta}: ${textoElegido}`}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-full border border-border control bg-surface px-4 transition-colors hover:bg-bg focus-visible:border-accent focus-visible:outline-none disabled:opacity-60 ${ocupado ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'}`}
      >
        <IconoBoton className="size-4 shrink-0 text-accent" />
        <span className={`flex-1 truncate text-left ${opcionElegida ? '' : 'text-muted'}`}>{textoElegido}</span>
        <ChevronDown className={`size-4 shrink-0 text-muted transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>

      {abierto && (
        <ul
          ref={lista}
          role="listbox"
          aria-label={etiqueta}
          tabIndex={-1}
          aria-activedescendant={`${prefijoId}-${resaltada}`}
          onKeyDown={alPresionarTecla}
          className="absolute top-full left-0 z-40 mt-2 flex max-h-80 w-full min-w-56 flex-col gap-1 overflow-y-auto rounded-2xl bg-surface p-2 shadow-xl outline-none"
        >
          {opciones.map((opcion, indice) => {
            const elegida = opcion.valor === valor
            const IconoOpcion = opcion.icono ?? icono
            return (
              <li
                key={opcion.valor}
                id={`${prefijoId}-${indice}`}
                role="option"
                aria-selected={elegida}
                onClick={() => elegir(indice)}
                onPointerMove={() => setResaltada(indice)}
                className={`${claseFila(indice)} ${elegida ? 'text-text' : 'text-muted'}`}
              >
                <IconoOpcion strokeWidth={1.75} className="size-4 shrink-0 text-accent" />
                <span className="flex-1 truncate">{opcion.texto}</span>
                {elegida && <Check className="size-4 shrink-0 text-accent" />}
              </li>
            )
          })}
          {accion && (
            <li
              id={`${prefijoId}-${opciones.length}`}
              role="option"
              aria-selected={false}
              onClick={() => elegir(opciones.length)}
              onPointerMove={() => setResaltada(opciones.length)}
              // Fija al pie: se ve aunque la lista tenga scroll.
              className={`${claseFila(opciones.length)} sticky -bottom-2 shrink-0 border-t border-border text-accent ${resaltada === opciones.length ? '' : 'bg-surface'}`}
            >
              <Plus className="size-4 shrink-0" />
              <span className="flex-1 truncate">{accion.texto}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
