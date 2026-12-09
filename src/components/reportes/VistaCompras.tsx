// "Cómo te compran": forma de pago, canal y entrega, juntos.

import { PESTANAS, formatear, type IdPestana } from '@/lib/reportes/pestanas'
import type { Agrupacion, DatosReportes } from '@/lib/reportes/tipos'
import { BloqueCircular } from './BloqueCircular'

// En el pago importa la plata; en canal y entrega, cuántos pedidos.
const BLOQUES: { id: IdPestana; titulo: string; mide: 1 | 2; unidad: [string, string] }[] = [
  { id: 'pago', titulo: 'Pago', mide: 2, unidad: ['pago', 'pagos'] },
  { id: 'origen', titulo: 'Canal', mide: 1, unidad: ['pedido', 'pedidos'] },
  { id: 'entrega', titulo: 'Entrega', mide: 1, unidad: ['pedido', 'pedidos'] },
]

export function VistaCompras({ datos, agrupacion }: { datos: DatosReportes; agrupacion: Agrupacion }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {BLOQUES.map(({ id, titulo, mide, unidad }) => (
        <BloqueCircular
          key={id}
          titulo={titulo}
          formato={mide === 1 ? 'numero' : 'precio'}
          partes={PESTANAS.find((p) => p.id === id)!.filas(datos, agrupacion).map(([nombre, cantidad, total]) => ({
            nombre: String(nombre),
            valor: Number(mide === 1 ? cantidad : total),
            detalle: `${cantidad} ${unidad[cantidad === 1 ? 0 : 1]} · ${formatear(total, 'precio')}`,
          }))}
        />
      ))}
    </div>
  )
}
