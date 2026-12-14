// Los productos de un pedido en Cocina y Entregas: cada uno separado por una línea, con su
// nombre más fuerte que lo que lleva adentro.

import { OpcionesItem } from '@/components/pedidos/OpcionesItem'
import type { PedidoPantalla } from '@/lib/pedidos/pedidos-pantallas'

export function ProductosPedido({ items }: { items: PedidoPantalla['items'] }) {
  return (
    <ul className="mt-4 flex flex-1 flex-col divide-y divide-border text-2xl leading-snug">
      {/* Key por posición: el mismo producto puede venir con otras opciones. */}
      {items.map((item, indice) => (
        <li key={indice} className="flex gap-2 py-2.5 first:pt-0">
          <span className="w-10 shrink-0 font-bold tabular-nums">{item.cantidad}×</span>
          <div className="min-w-0">
            <span className="font-semibold">{item.producto}</span>
            <OpcionesItem variacion={item.variacion} extras={item.extras} componentes={item.componentes} aclaracion={item.aclaracion} />
          </div>
        </li>
      ))}
    </ul>
  )
}
