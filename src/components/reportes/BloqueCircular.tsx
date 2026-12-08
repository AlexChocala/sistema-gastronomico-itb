// Una comparación: el gráfico circular y, debajo, los números de cada parte.

import type { Formato } from '@/lib/reportes/pestanas'
import { GraficoCircular } from './GraficoReporte'

type Parte = { nombre: string; valor: number; detalle: string }

export function BloqueCircular({ titulo, partes, formato }: { titulo: string; partes: Parte[]; formato: Formato }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border p-4">
      <h2 className="font-semibold text-text">{titulo}</h2>
      <GraficoCircular etiquetas={partes.map((p) => p.nombre)} valores={partes.map((p) => p.valor)} formato={formato} />
      <ul className="flex flex-col divide-y divide-border text-sm">
        {partes.map((parte) => (
          <li key={parte.nombre} className="flex flex-wrap justify-between gap-x-3 py-2">
            <span className="text-text">{parte.nombre}</span>
            <span className="text-muted tabular-nums">{parte.detalle}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
