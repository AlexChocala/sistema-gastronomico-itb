'use client'

// Interruptor de encendido/apagado: se entiende de un vistazo si está activo.

export function Interruptor({ activo, onCambiar, etiqueta, deshabilitado = false }: {
  activo: boolean
  onCambiar: (activo: boolean) => void
  etiqueta: string
  deshabilitado?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      disabled={deshabilitado}
      onClick={() => onCambiar(!activo)}
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50 ${activo ? 'bg-brand' : 'bg-border'}`}
    >
      <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow transition-transform motion-reduce:transition-none ${activo ? 'translate-x-5' : ''}`} />
    </button>
  )
}
