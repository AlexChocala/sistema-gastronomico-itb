'use client'

// Las tres tarjetas del modo del sistema (emprendedor, equipo chico, equipo grande). Las usa
// la configuración inicial y la pantalla Configuración, para que se vean igual en las dos.

import { ClipboardList, LockKeyhole, MapPin, Monitor, Store, User, Users, Wallet, type LucideIcon } from '@/components/icons'
import { INFO_MODOS, MODOS, type ModoSistema } from '@/lib/negocio/modos'

// Qué se usa en cada modo. No es una lista de ventajas: ayuda a elegir cómo trabajar. Los tres
// tienen los mismos renglones en el mismo orden (locales, pantallas, equipo y PIN) para compararlos.
const DETALLE_MODOS: Record<ModoSistema, { Icono: LucideIcon; puntos: { Icono: LucideIcon; texto: string }[] }> = {
  emprendedor: {
    Icono: User,
    puntos: [
      { Icono: MapPin, texto: '1 local' },
      { Icono: Wallet, texto: 'Caja y Pedidos' },
      { Icono: ClipboardList, texto: 'Todo desde "Pedidos"' },
      { Icono: User, texto: 'Trabajás solo' },
      { Icono: LockKeyhole, texto: 'Sin PIN' },
    ],
  },
  chico: {
    Icono: Users,
    puntos: [
      { Icono: MapPin, texto: '1 local' },
      { Icono: Wallet, texto: 'Caja y Pedidos' },
      { Icono: Monitor, texto: 'Cocina y entregas' },
      { Icono: Users, texto: 'Personal con roles' },
      { Icono: LockKeyhole, texto: 'PIN para todos' },
    ],
  },
  grande: {
    Icono: Store,
    puntos: [
      { Icono: MapPin, texto: 'Multisucursal' },
      { Icono: Wallet, texto: 'Caja y Pedidos' },
      { Icono: Monitor, texto: 'Cocina y entregas' },
      { Icono: Users, texto: 'Personal con roles' },
      { Icono: LockKeyhole, texto: 'PIN para todos' },
    ],
  },
}

interface TarjetasModoProps {
  // Nombre del grupo de radios: tiene que ser único si hay más de un grupo en la pantalla.
  nombre: string
  elegido: ModoSistema | null
  // Modo que está guardado hoy (solo en Configuración): se marca con "Actual".
  actual?: ModoSistema
  onElegir: (modo: ModoSistema) => void
  // En la configuración inicial: tarjetas que llenan el alto del paso, con el ícono y el título centrados arriba.
  grandes?: boolean
}

export function TarjetasModo({ nombre, elegido, actual, onElegir, grandes = false }: TarjetasModoProps) {
  return (
    <div className={`flex flex-col ${grandes ? 'flex-1 gap-6 [@media(max-height:760px)]:gap-2' : 'gap-2'}`}>
    <div role="radiogroup" aria-label="Modo del sistema" className={`grid gap-3 md:grid-cols-3 ${grandes ? 'flex-1' : ''}`}>
      {MODOS.map((opcion) => {
        const { Icono, puntos } = DETALLE_MODOS[opcion]
        const marcada = elegido === opcion
        return (
          <label
            key={opcion}
            className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
              grandes ? 'items-center pt-8 text-center [@media(max-height:760px)]:pb-1 [@media(max-height:760px)]:pt-3' : ''
            } ${
              marcada ? 'border-brand bg-brand/10' : 'border-border hover:bg-bg'
            }`}
          >
            <input
              type="radio"
              name={nombre}
              value={opcion}
              checked={marcada}
              onChange={() => onElegir(opcion)}
              className="sr-only"
            />
            <span className="mb-2 flex items-center justify-between">
              {grandes ? (
                <span
                  className={`mb-2 flex size-20 items-center justify-center rounded-full transition-colors [@media(max-height:760px)]:mb-0 [@media(max-height:760px)]:size-12 ${
                    marcada ? 'bg-brand text-on-brand' : 'bg-bg text-muted'
                  }`}
                >
                  <Icono aria-hidden="true" className="size-9 [@media(max-height:760px)]:size-6" />
                </span>
              ) : (
                <Icono aria-hidden="true" className={`h-6 w-6 ${marcada ? 'text-brand' : 'text-muted'}`} />
              )}
              {actual === opcion && (
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-muted">Actual</span>
              )}
            </span>
            <span className="text-base font-semibold">{INFO_MODOS[opcion].titulo}</span>
            <ul className="mt-2 flex w-full flex-col gap-4 border-t border-border pt-3 text-left text-sm text-muted [@media(max-height:760px)]:mt-0 [@media(max-height:760px)]:gap-2.5 [@media(max-height:760px)]:pt-2">
              {puntos.map((punto) => (
                <li key={punto.texto} className="flex items-start gap-2">
                  <punto.Icono aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                  {punto.texto}
                </li>
              ))}
            </ul>
          </label>
        )
      })}
    </div>
      <p className="text-center text-xs text-muted">Con el PIN cada uno firma lo que hace en la caja: turnos, cobros y retiros.</p>
    </div>
  )
}
