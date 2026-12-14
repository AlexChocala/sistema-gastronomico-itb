'use client'

// Menú del panel en celular: botón hamburguesa que abre el mismo sidebar de PC en un cajón
// lateral. <dialog> nativo: encierra el foco y cierra con Escape. Se cierra también con la
// X, tocando afuera, al elegir un enlace o al agrandar la pantalla. Entra y sale deslizando.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Menu, X } from '@/components/icons'
import { claseBotonIcono } from '@/components/ui/estilos-formulario'

// Lo mismo que dura la transición del cajón (duration-200).
const DURACION_MS = 200

export function MenuMovil({ children }: { children: ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  // Mientras sale sigue en pantalla, para que se vea la animación.
  const [cerrando, setCerrando] = useState(false)
  const dialogo = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!abierto) return
    const elemento = dialogo.current
    if (elemento && !elemento.open) elemento.showModal()
    // Desde este ancho el sidebar ya se ve fijo.
    const pantallaAncha = window.matchMedia('(min-width: 48rem)')
    const alCambiar = () => { if (pantallaAncha.matches) setAbierto(false) }
    pantallaAncha.addEventListener('change', alCambiar)
    return () => pantallaAncha.removeEventListener('change', alCambiar)
  }, [abierto])

  // Con un tiempo fijo y no con transitionend: con movimiento reducido no hay transición.
  useEffect(() => {
    if (!cerrando) return
    const espera = setTimeout(() => setAbierto(false), DURACION_MS)
    return () => clearTimeout(espera)
  }, [cerrando])

  function abrir() {
    setCerrando(false)
    setAbierto(true)
  }

  return (
    <div className="shrink-0 md:hidden">
      <button type="button" onClick={abrir} aria-haspopup="dialog" aria-label="Abrir el menú"
        className={`${claseBotonIcono} size-11! border-transparent! hover:bg-bg`}>
        <Menu className="size-6" aria-hidden="true" />
      </button>

      {abierto && (
        <dialog
          ref={dialogo}
          aria-label="Menú"
          data-cerrando={cerrando || undefined}
          onClose={() => setAbierto(false)}
          // Escape: se cierra con la misma animación.
          onCancel={(evento) => { evento.preventDefault(); setCerrando(true) }}
          // Un clic directo sobre el <dialog> es un clic en el fondo; un enlace ya elegido
          // también cierra.
          onClick={(evento) => {
            if (evento.target === evento.currentTarget || (evento.target as Element).closest('a[href]')) setCerrando(true)
          }}
          className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] overflow-hidden border-0 bg-surface p-0 text-text shadow-xl transition-transform duration-200 ease-out backdrop:bg-overlay backdrop:transition-opacity backdrop:duration-200 starting:-translate-x-full starting:backdrop:opacity-0 data-cerrando:-translate-x-full data-cerrando:backdrop:opacity-0 motion-reduce:transition-none motion-reduce:backdrop:transition-none"
        >
          <div className="relative h-full overflow-y-auto overscroll-contain">
            <button type="button" onClick={() => setCerrando(true)} aria-label="Cerrar el menú"
              className={`${claseBotonIcono} absolute top-5 right-3 text-muted hover:bg-bg hover:text-text`}>
              <X className="size-5" aria-hidden="true" />
            </button>
            {children}
          </div>
        </dialog>
      )}
    </div>
  )
}
