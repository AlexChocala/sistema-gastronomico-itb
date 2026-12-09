// Pestaña "Ventas": cada gráfico dice la respuesta en su título (mejor día o semana, hora
// pico). La tabla y el mapa de demanda quedan en "Ver más detalle".

import { useEffect, useState } from 'react'
import { ChevronDown } from '@/components/icons'
import { PESTANAS, formatear } from '@/lib/reportes/pestanas'
import { obtenerReportes } from '@/lib/reportes/reportes-api'
import { barrasDePeriodo, filasDe, horasConVentas, rangoDibujado } from '@/lib/reportes/secciones'
import type { Agrupacion, DatosReportes } from '@/lib/reportes/tipos'
import { BloqueCircular } from './BloqueCircular'
import type { Filtros } from './FiltrosReportes'
import { GraficoReporte } from './GraficoReporte'
import { MapaDemanda } from './MapaDemanda'
import { TablaReporte } from './TablaReporte'

const PERIODOS = { hoy: 'Últimos 7 días', semana: 'Esta semana', mes: 'Este mes', elegir: 'En estas fechas' }

// Con "Hoy" un solo día no se compara con nada: se piden también los 6 anteriores.
function useUltimosDias(datos: DatosReportes, { rango, hasta, sucursal }: Filtros) {
  const [ventas, setVentas] = useState<DatosReportes['ventasPorPeriodo'] | null>(null)

  useEffect(() => {
    if (rango !== 'hoy') return
    let vigente = true
    const { desde } = rangoDibujado(rango, hasta, hasta)
    obtenerReportes({ desde, hasta, sucursal, agrupacion: 'dia' })
      .then((resultado) => vigente && setVentas(resultado.datos.ventasPorPeriodo))
      // Si falla, queda solo el día de hoy.
      .catch(() => vigente && setVentas(null))
    return () => {
      vigente = false
    }
  }, [datos, rango, hasta, sucursal])

  return rango === 'hoy' ? ventas : null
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
  const ultimos = useUltimosDias(datos, filtros)
  const porPeriodo = PESTANAS.find((p) => p.id === 'periodo')!

  const { unidad, barras } = barrasDePeriodo(
    ultimos ?? datos.ventasPorPeriodo, agrupacion, rangoDibujado(filtros.rango, filtros.desde, filtros.hasta),
  )
  const mejor = barras.reduce((a, b) => (b.total > a.total ? b : a), barras[0])
  const articulo = unidad === 'semana' ? 'la semana ' : 'el '

  const horas = horasConVentas(datos.ventasPorHora)
  const pico = Math.max(0, ...horas.map((f) => f.cantidadPedidos))
  const horasPico = horas.filter((f) => f.cantidadPedidos === pico).map((f) => `${f.hora} h`)

  return (
    <>
      {/* El PDF toma los gráficos en este orden. */}
      <Tarjeta
        titulo={`${PERIODOS[filtros.rango]} · vendiste más ${articulo}`}
        respuesta={`${mejor.nombre}: ${formatear(mejor.total, 'precio')}`}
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
        titulo={horasPico.length > 1 ? 'Horas pico:' : 'Hora pico:'}
        respuesta={`${new Intl.ListFormat('es-AR').format(horasPico)} (${pico} ${pico === 1 ? 'pedido' : 'pedidos'}${horasPico.length > 1 ? ' cada una' : ''})`}
      >
        <GraficoReporte
          destacarMayor
          etiquetas={horas.map((f) => `${f.hora} h`)}
          valores={horas.map((f) => f.cantidadPedidos)}
          nombreSerie="Pedidos"
          formato="numero"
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
          <MapaDemanda demanda={datos.demanda} />
        </div>
      </details>
    </>
  )
}
