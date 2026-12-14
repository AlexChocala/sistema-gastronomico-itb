'use client'

// Modal de formulario: título y botones fijos, y scroll solo en el medio. Usa <dialog>
// con showModal(), que ya encierra el foco adentro y lo devuelve al cerrar. El error va
// arriba de los botones para que se vea aunque el contenido esté desplazado.

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, X } from '@/components/icons'
import { Aviso } from '@/components/ui/Aviso'
import { ModalCambiosSinGuardar } from '@/components/ui/ModalCambiosSinGuardar'
import { useSalidaConCambios } from '@/lib/utils/useSalidaConCambios'
import { claseBotonAcento, claseBotonIcono, claseBotonSecundario, clasePieVentana, claseBotonPie } from '@/components/ui/estilos-formulario'

interface ModalProps {
  titulo: string
  subtitulo: string
  onCerrar: () => void
  // Sin onGuardar, lo de adentro se guarda al tocarlo y abajo queda un solo botón, "Listo".
  onGuardar?: (evento: FormEvent) => void
  textoGuardar?: string
  // Mientras guarda no se puede cerrar ni volver a enviar.
  ocupado: boolean
  guardarDeshabilitado?: boolean
  error?: string
  // Para una vista dentro del mismo modal: flecha a la izquierda en lugar de la X.
  onVolver?: () => void
  // Reemplaza los botones de abajo (por ejemplo, para confirmar algo).
  pie?: ReactNode
  children: ReactNode
  // Texto con lo cargado en el formulario. Si cambió desde que se abrió, cerrar pregunta antes.
  huella?: string
}

// Con el modal abierto no hay enlaces para tocar: solo importa el aviso al recargar o cerrar.
const sinEnlaces = () => {}

export function Modal({
  titulo, subtitulo, onCerrar, onGuardar, textoGuardar, ocupado, guardarDeshabilitado = false, error, onVolver, pie, children, huella,
}: ModalProps) {
  const formulario = useRef<HTMLFormElement>(null)
  const [huellaInicial] = useState(huella)
  const [preguntando, setPreguntando] = useState(false)
  const hayCambios = huella !== huellaInicial
  useSalidaConCambios(hayCambios, sinEnlaces)

  // La X, Cancelar y Escape pasan por acá.
  function pedirCierre() {
    if (hayCambios) setPreguntando(true)
    else onCerrar()
  }
  const dialogo = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()

  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (!elemento.open) elemento.showModal()
    // El foco arranca en el modal y no en la X, que quedaría resaltada al abrir.
    elemento.focus()
    return () => elemento.close()
  }, [])

  // En window para que corra al final: si un desplegable o un panel interno ya usó el
  // Escape (preventDefault), el modal queda abierto.
  useEffect(() => {
    function alPresionarTecla(evento: KeyboardEvent) {
      if (evento.key !== 'Escape' || evento.defaultPrevented) return
      evento.preventDefault()
      if (!ocupado) (onVolver ?? pedirCierre)()
    }
    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  })

  return (
    <>
    <dialog
      ref={dialogo}
      tabIndex={-1}
      aria-labelledby={idTitulo}
      // El cierre lo decide React: se evita que el navegador lo cierre por su cuenta.
      onCancel={(evento) => evento.preventDefault()}
      // Un modal de PIN puede abrirse encima de otro formulario de Caja. Escape
      // debe cerrar solo el de arriba, sin llegar al listener del formulario inferior.
      onKeyDown={(evento) => {
        if (evento.key !== 'Escape' || evento.defaultPrevented) return
        evento.preventDefault()
        evento.stopPropagation()
        if (!ocupado) (onVolver ?? pedirCierre)()
      }}
      className="m-auto outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-3xl border-0 bg-surface p-0 text-text shadow-xl backdrop:bg-overlay open:flex"
    >
      <form ref={formulario} onSubmit={onGuardar ?? ((evento) => evento.preventDefault())} className="flex min-h-0 flex-col">
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4">
          {onVolver && (
            <button type="button" onClick={onVolver} disabled={ocupado} aria-label="Volver"
              className={`${claseBotonIcono} -ml-2 shrink-0 text-muted hover:bg-bg hover:text-text`}>
              <ArrowLeft className="size-5" />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={idTitulo} className="text-lg">{titulo}</h2>
            <p className="text-sm text-muted">{subtitulo}</p>
          </div>
          {!onVolver && (
            <button type="button" onClick={pedirCierre} disabled={ocupado} aria-label="Cerrar"
              className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}>
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-6 pt-1 pb-6">{children}</div>

        <div className="flex flex-col gap-3 border-t border-border px-6 py-4">
          {error && <Aviso tipo="error">{error}</Aviso>}
          {pie ?? (onGuardar ? (
            <div className={clasePieVentana}>
              <button type="button" onClick={pedirCierre} disabled={ocupado}
                className={`${claseBotonSecundario} ${claseBotonPie}`}>
                Cancelar
              </button>
              <button type="submit" disabled={ocupado || guardarDeshabilitado} className={`${claseBotonAcento} ${claseBotonPie}`}>
                {ocupado ? 'Guardando...' : textoGuardar}
              </button>
            </div>
          ) : (
            <div className={clasePieVentana}>
              <button type="button" onClick={onCerrar} disabled={ocupado || guardarDeshabilitado} className={`${claseBotonAcento} ${claseBotonPie}`}>Listo</button>
            </div>
          ))}
        </div>
      </form>
    </dialog>
    {preguntando && (
      <ModalCambiosSinGuardar
        ocupado={false}
        onGuardar={() => {
          // Primero se cierra el aviso: así la validación puede mostrar el campo que falte.
          flushSync(() => setPreguntando(false))
          if (!guardarDeshabilitado) formulario.current?.requestSubmit()
        }}
        onDescartar={() => { setPreguntando(false); onCerrar() }}
        onSeguir={() => setPreguntando(false)}
      />
    )}
    </>
  )
}
