'use client'

// Marco común de la creación rápida dentro de un formulario (categoría, extra): se abre
// en el lugar, sin apilar otro modal. Escape cancela solo el panel.

import { useEffect, useRef, type ReactNode } from 'react'

interface PanelCreacionRapidaProps {
  titulo: string
  // Qué pasa con lo que se crea; una sola línea.
  nota: string
  // Sin onCancelar el panel es obligatorio (ej. todavía no hay ninguna categoría).
  onCancelar?: () => void
  ocupado: boolean
  error: string
  children: ReactNode
}

export function PanelCreacionRapida({ titulo, nota, onCancelar, ocupado, error, children }: PanelCreacionRapidaProps) {
  const panel = useRef<HTMLDivElement>(null)

  // Se abre en el lugar: si queda cortado por el scroll del formulario, se acomoda.
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <div
      ref={panel}
      role="group"
      aria-label={titulo}
      onKeyDown={(evento) => {
        if (evento.key !== 'Escape' || !onCancelar) return
        evento.preventDefault()
        if (!ocupado) onCancelar()
      }}
      className="flex w-full flex-col gap-3 rounded-2xl bg-bg p-4 text-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">{titulo}</p>
        {onCancelar && (
          <button type="button" onClick={onCancelar} disabled={ocupado}
            className="shrink-0 cursor-pointer text-xs text-muted underline underline-offset-2 hover:text-text">
            Cancelar
          </button>
        )}
      </div>
      {children}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <p className="text-xs text-muted">{nota}</p>
    </div>
  )
}
