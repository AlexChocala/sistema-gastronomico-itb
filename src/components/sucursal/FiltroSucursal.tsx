// Ver lo de la sucursal activa o todo el catálogo. Es un toggle y no un desplegable porque
// se va y vuelve seguido entre las dos vistas.

import { Store } from '@/components/icons'

export function FiltroSucursal({ nombre, todas, onCambiar }: {
  nombre: string
  todas: boolean
  onCambiar: (todas: boolean) => void
}) {
  const opciones = [
    { valor: false, texto: nombre, descripcion: `Solo ${nombre}` },
    { valor: true, texto: 'Todas', descripcion: 'Todas las sucursales' },
  ]
  return (
    <div className="grid grid-cols-2 gap-1 rounded-full bg-surface-muted/60 p-1 text-sm">
      {opciones.map(({ valor, texto, descripcion }) => (
        <button key={String(valor)} type="button" onClick={() => onCambiar(valor)}
          aria-pressed={todas === valor} aria-label={descripcion} title={descripcion}
          className={`inline-flex cursor-pointer items-center justify-center gap-1.5 truncate rounded-full px-3 py-1.5 transition-colors ${todas === valor ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'}`}>
          {!valor && <Store className="size-3.5 shrink-0 text-accent" />}
          {texto}
        </button>
      ))}
    </div>
  )
}
