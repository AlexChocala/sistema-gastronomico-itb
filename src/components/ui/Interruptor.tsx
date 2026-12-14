'use client'

// Interruptor de encendido/apagado: se entiende de un vistazo si está activo.
// En celular mide 52x32 y el ::after amplía la zona táctil a 48px de alto o más, para tocarlo con el dedo.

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
      className={`relative h-8 w-13 shrink-0 after:absolute after:-inset-2 sm:h-6 sm:w-11 sm:after:-inset-1 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50 ${activo ? 'bg-brand' : 'bg-border'}`}
    >
      <span className={`absolute top-0.5 left-0.5 size-7 rounded-full sm:size-5 bg-surface shadow transition-transform motion-reduce:transition-none ${activo ? 'translate-x-5' : ''}`} />
    </button>
  )
}
