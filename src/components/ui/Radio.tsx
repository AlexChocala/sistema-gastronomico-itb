// Opción única con el mismo criterio que Casilla: la nativa con accent-color Chrome la
// dibuja con un aro oscuro. Sigue siendo un <input type="radio">, así que teclado y
// lectores de pantalla no cambian.

import type { InputHTMLAttributes } from 'react'

export function Radio(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  return (
    <input
      {...props}
      type="radio"
      className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-border bg-surface transition-[border-width,border-color] checked:border-[6px] checked:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-60"
    />
  )
}
