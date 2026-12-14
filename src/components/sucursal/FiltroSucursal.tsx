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
    <div className="segmentado">
      {opciones.map(({ valor, texto, descripcion }) => (
        <button key={String(valor)} type="button" onClick={() => onCambiar(valor)}
          aria-pressed={todas === valor} aria-label={descripcion} title={descripcion}
          className="segmentado-item">
          {!valor && <Store className="size-3.5 shrink-0 text-accent" />}
          {texto}
        </button>
      ))}
    </div>
  )
}
