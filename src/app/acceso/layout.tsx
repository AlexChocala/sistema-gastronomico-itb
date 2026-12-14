// Layout de 2 columnas para toda la sección pública de acceso (bienvenida, login,
// recupero de contraseña, cambio forzado). Columna izquierda: contenido de cada
// página hija. Columna derecha: identidad del sistema (decorativa).

import type { ReactNode } from 'react'
import { Bike, BookOpen, ChartColumn, ChefHat, Wallet } from '@/components/icons'

// Panel decorativo con la identidad del sistema.
function PanelMarca() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full flex-col justify-center overflow-hidden rounded-3xl bg-brand p-10 text-on-brand"
    >
      <span className="absolute -top-24 -right-24 size-80 rounded-full bg-on-brand/10" />
      <span className="absolute -bottom-32 -left-20 size-96 rounded-full bg-on-brand/10" />

      <div className="relative flex flex-col gap-8">
        <div>
          <p className="text-4xl leading-tight font-semibold tracking-tight">
            Todo tu restaurante,
            <br />
            en un solo lugar.
          </p>
          <p className="mt-3 max-w-md text-sm text-on-brand/80">
            Tomá pedidos en el local y online, seguí la cocina en tiempo real, manejá la caja y anticipá la demanda de cada sucursal.
          </p>
        </div>

        <ul className="flex flex-wrap gap-2 text-sm">
          {[
            { texto: 'Caja', icono: Wallet },
            { texto: 'Cocina', icono: ChefHat },
            { texto: 'Delivery', icono: Bike },
            { texto: 'Reportes', icono: ChartColumn },
            { texto: 'Carta online', icono: BookOpen },
          ].map(({ texto, icono: Icono }) => (
            <li key={texto} className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-text shadow-sm">
              <Icono className="size-4" />
              {texto}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default function AccesoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-surface md:grid-cols-2">
      <div className="flex flex-col p-6 md:p-10">
        <main className="flex flex-1 items-center justify-center py-10">{children}</main>
      </div>

      <div className="hidden p-3 md:block">
        <PanelMarca />
      </div>
    </div>
  )
}
