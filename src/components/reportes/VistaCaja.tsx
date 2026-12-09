// Pestaña "Caja": cada turno dice de una si faltó o sobró plata. El arqueo completo se
// abre al tocarlo.

import { ChevronDown } from '@/components/icons'
import { formatear } from '@/lib/reportes/pestanas'
import type { TurnoReporte } from '@/lib/reportes/tipos'

// 'AAAA-MM-DDTHH:mm' → 'DD/MM' y 'DD/MM HH:mm'
const dia = (fecha: string) => fecha.slice(0, 10).split('-').reverse().slice(0, 2).join('/')
const diaYHora = (fecha: string) => `${dia(fecha)} ${fecha.slice(11)}`
const precio = (valor: number) => formatear(valor, 'precio')

function resultado({ diferencia }: TurnoReporte) {
  if (diferencia === null) return { texto: 'Abierta', color: 'bg-info-surface text-info' }
  if (diferencia < 0) return { texto: `Faltaron ${precio(-diferencia)}`, color: 'bg-danger-surface text-danger' }
  if (diferencia > 0) return { texto: `Sobraron ${precio(diferencia)}`, color: 'bg-warning-surface text-warning' }
  return { texto: 'Cerró justo', color: 'bg-success-surface text-success' }
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{nombre}</dt>
      <dd className="break-words text-text tabular-nums">{valor}</dd>
    </div>
  )
}

export function VistaCaja({ turnos }: { turnos: TurnoReporte[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {turnos.map((turno) => {
        const { texto, color } = resultado(turno)
        return (
          <li key={turno.idTurno}>
            <details className="group rounded-2xl border border-border">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 rounded-2xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words text-text">{dia(turno.apertura)} · {turno.cerro ?? turno.abrio}</span>
                  <span className="block text-sm text-muted">{turno.caja} · {turno.sucursal}</span>
                </span>
                <span className={`rounded-full px-3 py-1 font-semibold tabular-nums ${color}`}>{texto}</span>
                <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>

              <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Dato nombre="Abrió" valor={`${turno.abrio} · ${diaYHora(turno.apertura)}`} />
                  <Dato nombre="Cerró" valor={turno.cierre ? `${turno.cerro} · ${diaYHora(turno.cierre)}` : 'Todavía abierta'} />
                  <Dato nombre="Efectivo inicial" valor={precio(turno.montoInicial)} />
                  <Dato nombre="Efectivo cobrado" valor={precio(turno.efectivoCobrado)} />
                  <Dato nombre="Transferencias" valor={precio(turno.transferenciaCobrada)} />
                  <Dato nombre="Retiros de efectivo" valor={precio(turno.efectivoRetirado ?? 0)} />
                  <Dato nombre="Tenía que haber" valor={turno.efectivoEsperado === null ? '-' : precio(turno.efectivoEsperado)} />
                  <Dato nombre="Se contó" valor={turno.efectivoContado === null ? '-' : precio(turno.efectivoContado)} />
                </dl>
                {turno.retiros && turno.retiros.length > 0 && (
                  <ul className="flex flex-col gap-1 text-sm text-muted">
                    {turno.retiros.map((retiro, indice) => (
                      <li key={indice} className="break-words">
                        {diaYHora(retiro.fecha)} · {retiro.responsable} · {precio(retiro.monto)} · {retiro.motivo}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
