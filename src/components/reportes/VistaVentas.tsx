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

// Con "Hoy" lo esperado sale de los mismos días de la semana de las últimas 4 semanas, sin
// contar hoy: así no se mezcla con lo que ya vendiste.
const SEMANAS_DE_HISTORIAL = 4

function useDemandaEsperadaDeHoy({ rango, hasta, sucursal }: Filtros) {
  const [demanda, setDemanda] = useState<DemandaEsperada[] | null>(null)

  useEffect(() => {
    if (rango !== 'hoy') return
    let vigente = true
    const diaSemana = aFecha(hasta).getUTCDay()
    obtenerReportes({ desde: sumarDias(hasta, -7 * SEMANAS_DE_HISTORIAL), hasta: sumarDias(hasta, -1), sucursal, agrupacion: 'dia' })
      .then((resultado) => vigente && setDemanda(resultado.datos.demanda.filter((franja) => franja.diaSemana === diaSemana)))
      // Si falla, no se muestra la estimación: lo de hoy se ve igual.
      .catch(() => vigente && setDemanda(null))
    return () => {
      vigente = false
    }
  }, [rango, hasta, sucursal])

  return rango === 'hoy' ? demanda : null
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
  const esperadaHoy = useDemandaEsperadaDeHoy(filtros)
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

      <details className="group">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded-full text-sm font-medium text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
          Ver más detalle
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-3 flex flex-col gap-5">
          <TablaReporte columnas={porPeriodo.columnas} filas={filasDe(porPeriodo, datos, agrupacion)} />
          {!hoy ? (
            <MapaDemanda demanda={datos.demanda} />
          ) : esperadaHoy && esperadaHoy.length > 0 ? (
            <MapaDemanda
              demanda={esperadaHoy}
              titulo={`Demanda esperada para hoy (${DIAS_SEMANA[aFecha(filtros.hasta).getUTCDay()].toLowerCase()})`}
              nota={`Estimación: promedio de los últimos ${DIAS_SEMANA[aFecha(filtros.hasta).getUTCDay()].toLowerCase()} de las últimas ${SEMANAS_DE_HISTORIAL} semanas. No son ventas de hoy.`}
            />
          ) : (
            <p className="text-sm text-muted">Todavía no hay historial de este día para estimar la demanda.</p>
          )}
        </div>
      </details>
    </>
  )
}
