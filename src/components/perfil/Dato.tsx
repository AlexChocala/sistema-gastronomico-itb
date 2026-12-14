// Casilla del Perfil: ícono, nombre del dato, valor y, si se puede cambiar, su botón.

import type { ReactNode } from 'react'
import type { LucideIcon } from '@/components/icons'

export function Dato({ icono: Icono, label, accion, className = '', children }: {
  icono: LucideIcon
  label: string
  accion?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`flex min-w-0 items-center gap-3 rounded-2xl bg-bg p-4 sm:p-5 ${className}`}>
      <span className="flex size-10 shrink-0 sm:size-12 items-center justify-center rounded-full bg-surface text-muted">
        <Icono className="size-4 sm:size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted sm:text-sm">{label}</p>
        <p className="wrap-anywhere sm:text-lg">{children}</p>
      </div>
      {accion}
    </div>
  )
}
