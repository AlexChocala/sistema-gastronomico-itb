// Pestaña "Productos": el combo cuenta como un producto más. Lo que eligieron dentro no es
// una venta aparte: se ve solo si se pide.

import { ChevronDown } from '@/components/icons'
import { formatear } from '@/lib/reportes/pestanas'
import { contenidoDeCombos } from '@/lib/reportes/secciones'
import type { DatosReportes } from '@/lib/reportes/tipos'
import { GraficoReporte } from './GraficoReporte'

function Eleccion({ contenido }: { contenido: string }) {
  return (
    <details className="group">
      <summary className="mt-1 flex w-fit cursor-pointer list-none items-center gap-1 rounded-full text-sm text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        Ver qué eligieron
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <ul className="mt-1 text-sm text-muted">
        {contenido.split(' · ').map((parte) => <li key={parte} className="break-words">{parte}</li>)}
      </ul>
    </details>
  )
}

export function VistaProductos({ datos }: { datos: DatosReportes }) {
  const productos = datos.productosMasVendidos
  const contenidos = contenidoDeCombos(datos.componentesVendidos)
  // La lista corta en los 10 más vendidos: los demás combos igual muestran qué llevaron.
  const otrosCombos = [...contenidos].filter(([combo]) => !productos.some((p) => p.nombre === combo))

  return (
    <>
      <GraficoReporte
        horizontal
        etiquetas={productos.map((f) => f.nombre)}
        valores={productos.map((f) => f.cantidad)}
        nombreSerie="Vendidos"
        formato="numero"
      />

      <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
        {productos.map((producto) => (
          <li key={producto.idProducto} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium break-words text-text">{producto.nombre}</p>
              {contenidos.has(producto.nombre) && <Eleccion contenido={contenidos.get(producto.nombre)!} />}
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="font-semibold text-text">{formatear(producto.totalVendido, 'precio')}</p>
              <p className="text-sm text-muted">{producto.cantidad} {producto.cantidad === 1 ? 'vendido' : 'vendidos'}</p>
            </div>
          </li>
        ))}
        {otrosCombos.map(([combo, contenido]) => (
          <li key={combo} className="px-4 py-3">
            <p className="font-medium break-words text-text">{combo}</p>
            <Eleccion contenido={contenido} />
          </li>
        ))}
      </ul>
    </>
  )
}
