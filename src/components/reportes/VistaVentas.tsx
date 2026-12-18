// Pestaña "Ventas": cada gráfico dice la respuesta en su título (mejor día o semana, hora
// pico). La tabla y el mapa de demanda quedan en "Ver más detalle".

import { useEffect, useState } from 'react'
import { ChevronDown } from '@/components/icons'
import { DIAS_SEMANA, PESTANAS, formatear } from '@/lib/reportes/pestanas'
import { obtenerReportes } from '@/lib/reportes/reportes-api'
import { aFecha, barrasDePeriodo, filasDe, franjasHorarias, rangoDibujado, sumarDias } from '@/lib/reportes/secciones'
import type { Agrupacion, DatosReportes, DemandaEsperada } from '@/lib/reportes/tipos'
import { BloqueCircular } from './BloqueCircular'
import type { Filtros } from './FiltrosReportes'
import { GraficoLinea, GraficoReporte } from './GraficoReporte'
import { MapaDemanda } from './MapaDemanda'
import { TablaReporte } from './TablaReporte'

// La demanda estimada sale del historial de pedidos: las 4 semanas anteriores al período
// elegido, promediadas por día de la semana y hora. Así no se mezcla con lo ya vendido.
const SEMANAS_DE_HISTORIAL = 4

// Días de la semana (0 = domingo) que toca el período; con 7 días o más, todos.
function diasDeLaSemanaDelPeriodo(desde: string, hasta: string) {
  const dias = new Set<number>()
  for (let dia = desde, cantidad = 0; dia <= hasta && cantidad < 7; dia = sumarDias(dia, 1), cantidad++) {
    dias.add(aFecha(dia).getUTCDay())
  }
  return dias
}

function useDemandaEstimada({ rango, desde, hasta, sucursal }: Filtros) {
  const [demanda, setDemanda] = useState<DemandaEsperada[] | null>(null)
  const periodo = rangoDibujado(rango, desde, hasta)

  useEffect(() => {
    let vigente = true
    const dias = diasDeLaSemanaDelPeriodo(periodo.desde, periodo.hasta)
    obtenerReportes({
      desde: sumarDias(periodo.desde, -7 * SEMANAS_DE_HISTORIAL), hasta: sumarDias(periodo.desde, -1), sucursal, agrupacion: 'dia',
    })
      .then((resultado) => vigente && setDemanda(resultado.datos.demanda.filter((franja) => dias.has(franja.diaSemana))))
      // Si falla, no se muestra la estimación: lo demás se ve igual.
      .catch(() => vigente && setDemanda(null))
    return () => {
      vigente = false
    }
  }, [periodo.desde, periodo.hasta, sucursal])

  return demanda
}

const PERIODO_DE: Record<Filtros['rango'], string> = {
  hoy: 'hoy', semana: 'esta semana', mes: 'este mes', elegir: 'las fechas elegidas',
}

function Tarjeta({ titulo, respuesta, children }: { titulo: string; respuesta: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border p-4">
      <h2 className="text-lg text-text">
        {titulo} <strong>{respuesta}</strong>
      </h2>
      {children}
    </section>
  )
}

export function VistaVentas({ datos, agrupacion, filtros }: { datos: DatosReportes; agrupacion: Agrupacion; filtros: Filtros }) {
  const porPeriodo = PESTANAS.find((p) => p.id === 'periodo')!

  const { unidad, barras } = barrasDePeriodo(
    datos.ventasPorPeriodo, agrupacion, rangoDibujado(filtros.rango, filtros.desde, filtros.hasta),
  )
  const hoy = filtros.rango === 'hoy'
  const estimada = useDemandaEstimada(filtros)
  const mayorDemanda = estimada?.reduce((a, b) => (b.promedioPedidos > a.promedioPedidos ? b : a), estimada[0])
  const periodoElegido = rangoDibujado(filtros.rango, filtros.desde, filtros.hasta)
  const variosDias = diasDeLaSemanaDelPeriodo(periodoElegido.desde, periodoElegido.hasta).size > 1
  const mejor = barras.reduce((a, b) => (b.total > a.total ? b : a), barras[0])

  const franjas = franjasHorarias(datos.ventasPorHora)
  const pico = Math.max(0, ...franjas.map((f) => f.cantidadPedidos))
  const mejoresFranjas = franjas.filter((f) => f.cantidadPedidos === pico).map((f) => `${f.desde} a ${f.hasta} h`)

  return (
    <>
      {/* El PDF toma los gráficos en este orden. */}
      <Tarjeta
        titulo={hoy ? 'Ventas de hoy:' : `Tu mejor ${unidad}:`}
        respuesta={hoy ? formatear(mejor.total, 'precio') : `${mejor.nombre}: ${formatear(mejor.total, 'precio')}`}
      >
        <GraficoReporte
          destacarMayor
          etiquetas={barras.map((barra) => barra.etiqueta)}
          valores={barras.map((barra) => barra.total)}
          nombreSerie="Total vendido"
          formato="precio"
        />
      </Tarjeta>

      <Tarjeta
        titulo="Cuando más te compran:"
        respuesta={`${new Intl.ListFormat('es-AR').format(mejoresFranjas)} (${pico} ${pico === 1 ? 'pedido' : 'pedidos'}${mejoresFranjas.length > 1 ? ' cada una' : ''})`}
      >
        <GraficoLinea
          etiquetas={franjas.map((f) => `${f.desde}–${f.hasta} h`)}
          valores={franjas.map((f) => f.cantidadPedidos)}
          nombreSerie="Pedidos"
        />
      </Tarjeta>

      {datos.ventasPorSucursal && (
        <BloqueCircular
          titulo="Por sucursal"
          formato="precio"
          partes={datos.ventasPorSucursal.map((f) => ({
            nombre: f.nombre,
            valor: f.totalVendido,
            detalle: `${f.cantidadPedidos} ${f.cantidadPedidos === 1 ? 'pedido' : 'pedidos'} · ${formatear(f.totalVendido, 'precio')}`,
          }))}
        />
      )}

      <section className="rounded-2xl border border-border p-4">
        {estimada && estimada.length > 0 && mayorDemanda ? (
          <MapaDemanda
            demanda={estimada}
            titulo={
              <>
                Demanda estimada para {PERIODO_DE[filtros.rango]}:{' '}
                <strong>
                  {variosDias ? `${DIAS_SEMANA[mayorDemanda.diaSemana].toLowerCase()} ` : ''}de {mayorDemanda.hora} a {mayorDemanda.hora + 1} h
                  {' '}(unos {formatear(mayorDemanda.promedioPedidos, 'numero')} {mayorDemanda.promedioPedidos === 1 ? 'pedido' : 'pedidos'})
                </strong>
              </>
            }
            nota={`Estimación según los pedidos de las últimas ${SEMANAS_DE_HISTORIAL} semanas anteriores al período: cuanto más grande el círculo, más pedidos suelen entrar. No son ventas ya realizadas.`}
          />
        ) : (
          <p className="text-sm text-muted">
            {estimada ? 'Todavía no hay historial de pedidos para estimar la demanda de este período.' : 'Calculando la demanda estimada…'}
          </p>
        )}
      </section>

      <details className="group">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-full text-sm font-medium text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          Ver más detalle
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-3 flex flex-col gap-5">
          <TablaReporte columnas={porPeriodo.columnas} filas={filasDe(porPeriodo, datos, agrupacion)} />
        </div>
      </details>
    </>
  )
}
