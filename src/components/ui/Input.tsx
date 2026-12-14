// Input genérico con label y mensaje de error opcional, para no repetir ese markup
// en cada formulario de components/forms. Los colores salen de los tokens de
// styles/theme.css.

import type { InputHTMLAttributes, ReactNode } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  // Ícono decorativo a la izquierda, dentro del campo.
  icono?: ReactNode
}

export function Input({ label, error, id, icono, className = '', ...props }: InputProps) {
  // Con id, el error queda asociado al campo para los lectores de pantalla.
  const idError = error && id ? `${id}-error` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
      </label>
      <div className="relative">
        {icono && (
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2 text-accent">{icono}</span>
        )}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={idError}
        className={`rounded-md border border-border bg-surface px-3 py-2 text-text outline-none focus:border-accent ${className} ${icono ? 'w-full pl-11' : 'w-full'}`}
        {...props}
      />
      </div>
      {error && <span id={idError} className="text-sm text-danger">{error}</span>}
    </div>
  )
}
