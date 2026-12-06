// Casilla con la tilde siempre del color del texto sobre naranja (blanca). La nativa con
// accent-color no lo garantiza: Chrome la dibuja oscura sobre el naranja del sistema.
// Sigue siendo un <input type="checkbox">, así que teclado y lectores de pantalla no cambian.

import type { InputHTMLAttributes } from 'react'
import { Check } from '@/components/icons'

export function Casilla(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  return (
    <span className="relative inline-grid size-5 shrink-0 place-items-center">
      <input
        {...props}
        type="checkbox"
        className="peer size-5 cursor-pointer appearance-none rounded-md border-2 border-border bg-surface checked:border-brand checked:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-60"
      />
      <Check aria-hidden="true" strokeWidth={3}
        className="pointer-events-none absolute size-3.5 text-on-brand opacity-0 peer-checked:opacity-100" />
    </span>
  )
}
