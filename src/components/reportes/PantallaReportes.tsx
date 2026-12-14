'use client'

// Pantalla de Reportes (contenedor): filtros, pedido de datos, resumen y pestañas.
// Arranca en "Hoy" y en la sucursal de la barra superior; si esa cambia, se reinicia.

import { useEffect, useRef, useState } from 'react'
import { Search, X } from '@/components/icons'
import { buscarPedidos } from '@/lib/reportes/buscar-pedidos'
import { buscarRetiros } from '@/lib/reportes/buscar-retiros'
import { empleadosDe, pedidosDeEmpleado, resumenDeEmpleado } from '@/lib/reportes/participacion'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import { Aviso } from '@/components/ui/Aviso'
import { EVENTO_PEDIDOS_ACTUALIZADOS, INTERVALO_ACTUALIZACION_MS } from '@/lib/pedidos/pedidos-pantallas'
import { fechasDelAtajo } from '@/lib/reportes/fechas'
import type { NegocioReporte } from '@/lib/reportes/exportar-pdf'
import { PESTANAS, formatear } from '@/lib/reportes/pestanas'
import { SECCIONES, tablasDeSeccion, type IdSeccion } from '@/lib/reportes/secciones'
import { obtenerReportes, type ResultadoReportes } from '@/lib/reportes/reportes-api'
import type { Agrupacion, DatosReportes } from '@/lib/reportes/tipos'
import type { OpcionSucursal } from '@/lib/sucursales/sucursal-activa'
import { MENSAJES } from '@/lib/utils/mensajes'
import { ExportarReporte, type ContextoDescarga } from './ExportarReporte'
import { FiltrosReportes, type Filtros } from './FiltrosReportes'
import { TablaReporte } from './TablaReporte'
import { VistaCaja } from './VistaCaja'
import { VistaCompras } from './VistaCompras'
import { VistaProductos } from './VistaProductos'
import { VistaVentas } from './VistaVentas'

const DIA_MS = 24 * 60 * 60 * 1000

// Columnas del detalle que se ven en pantalla; la exportación lleva todas.
const COLUMNAS_DETALLE_VISIBLES = [
  'N.º', 'Fecha', 'Cliente', 'Cobrado por', 'Cancelado o modificado', 'Canal', 'Entrega',
  'Estado del pedido', 'Pago', 'Vendido',
  'Subtotal', 'Recargo delivery', 'Total',
]

// PNG de cada gráfico en el orden en que se ven, que es el de las tablas del PDF. Uno
// que está plegado no se dibujó todavía y no tiene tamaño.
function imagenesDe(panel: HTMLDivElement | null) {
  return [...(panel?.querySelectorAll('canvas') ?? [])].map((canvas) => (canvas.width > 0 ? canvas.toDataURL('image/png') : null))
}

// El gráfico de período se agrupa solo según el largo del rango, para que no queden
// cientos de barras: hasta 31 días, por día; hasta ~6 meses, por semana; más, por mes.
function agrupacionDelRango(desde: string, hasta: string): Agrupacion {
  const dias = (new Date(hasta + 'T00:00:00Z').getTime() - new Date(desde + 'T00:00:00Z').getTime()) / DIA_MS + 1
  if (dias <= 31) return 'dia'
  return dias <= 183 ? 'semana' : 'mes'
}

// `clave` identifica la consulta: si no coincide con la actual, se está cargando otra.
type Estado = { clave: string; resultado: ResultadoReportes | null; error: string | null }

export function PantallaReportes({ negocio }: { negocio: NegocioReporte }) {
  const { sucursal, puedeElegir, opciones } = useSucursalActiva()

  if (!sucursal && !puedeElegir) {
    return (
      <Aviso tipo="advertencia" titulo="Sin sucursal asignada">
        Pedile a un administrador que te asigne una sucursal para ver sus reportes.
      </Aviso>
    )
  }

  return (
    <ContenidoReportes
      key={sucursal?.idSucursal ?? 'todas'}
      negocio={negocio}
      sucursalInicial={sucursal?.idSucursal ?? 'todas'}
      sucursalFija={puedeElegir ? null : (sucursal?.nombre ?? '')}
      opciones={opciones}
    />
  )
}

interface ContenidoReportesProps {
  negocio: NegocioReporte
  sucursalInicial: number | 'todas'
  sucursalFija: string | null
  opciones: OpcionSucursal[]
}

function ContenidoReportes({ negocio, sucursalInicial, sucursalFija, opciones }: ContenidoReportesProps) {
  const [filtros, setFiltros] = useState<Filtros>(() => ({ rango: 'hoy', ...fechasDelAtajo('hoy'), sucursal: sucursalInicial }))
  const [intento, setIntento] = useState(0)
  const [estado, setEstado] = useState<Estado>({ clave: '', resultado: null, error: null })

  const { desde, hasta, sucursal } = filtros
  const rangoValido = desde <= hasta
  const agrupacion = agrupacionDelRango(desde, hasta)
  const clave = `${desde}|${hasta}|${sucursal}|${agrupacion}|${intento}`
  const cargando = rangoValido && estado.clave !== clave

  useEffect(() => {
    if (!rangoValido) return
    let vigente = true
    let enCurso = false
    let repetir = false
    const consultar = async () => {
      if (!vigente || document.hidden) return
      if (enCurso) {
        repetir = true
        return
      }
      enCurso = true
      try {
        const resultado = await obtenerReportes({ desde, hasta, sucursal, agrupacion })
        if (vigente) setEstado({ clave, resultado, error: null })
      } catch (error: unknown) {
        if (vigente) {
          setEstado((previo) => ({
            clave, resultado: previo.clave === clave ? previo.resultado : null,
            error: error instanceof Error ? error.message : MENSAJES.panel.errorGenerico,
          }))
        }
      } finally {
        enCurso = false
        if (repetir && vigente) {
          repetir = false
          void consultar()
        }
      }
    }
    const actualizar = () => void consultar()
    void consultar()
    const temporizador = setInterval(actualizar, INTERVALO_ACTUALIZACION_MS)
    document.addEventListener('visibilitychange', actualizar)
    window.addEventListener('focus', actualizar)
    window.addEventListener(EVENTO_PEDIDOS_ACTUALIZADOS, actualizar)
    return () => {
      vigente = false
      clearInterval(temporizador)
      document.removeEventListener('visibilitychange', actualizar)
      window.removeEventListener('focus', actualizar)
      window.removeEventListener(EVENTO_PEDIDOS_ACTUALIZADOS, actualizar)
    }
  }, [clave, rangoValido, desde, hasta, sucursal, agrupacion])

  const datos = estado.resultado?.datos
  const aFechaLegible = (fecha: string) => fecha.split('-').reverse().join('/')
  const contexto: ContextoDescarga = {
    negocio,
    periodo: desde === hasta ? aFechaLegible(desde) : `Del ${aFechaLegible(desde)} al ${aFechaLegible(hasta)}`,
    sucursal:
      sucursal === 'todas'
        ? 'Todas las sucursales'
        : (sucursalFija ?? opciones.find((opcion) => opcion.idSucursal === sucursal)?.nombre ?? ''),
    sufijoArchivo: desde === hasta ? desde : `${desde}_${hasta}`,
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-text">Reportes</h1>
        <p className="text-sm text-muted">Ventas de pedidos pagados, aunque todavía no se hayan entregado.</p>
      </header>

      <FiltrosReportes filtros={filtros} onCambiar={setFiltros} sucursalFija={sucursalFija} opciones={opciones} />

      {!rangoValido && <Aviso tipo="error">La fecha &quot;Desde&quot; no puede ser posterior a &quot;Hasta&quot;.</Aviso>}
      {estado.error && (
        <Aviso tipo="error" accion={{ texto: 'Reintentar', onClick: () => setIntento((n) => n + 1) }}>
          {estado.error}
        </Aviso>
      )}
      {estado.resultado?.esEjemplo && (
        <Aviso tipo="info" titulo="Datos de ejemplo">
          Los reportes todavía no están conectados con la base: estos números son de prueba.
        </Aviso>
      )}

      {datos ? (
        <div aria-busy={cargando} className={`flex flex-col gap-6 transition-opacity ${cargando ? 'opacity-60' : ''}`}>
          <Resumen datos={datos} />
          <Pestanas
            datos={datos}
            filtros={filtros}
            agrupacion={agrupacion}
            contexto={contexto}
            descargasHabilitadas={!cargando}
          />
        </div>
      ) : (
        cargando && <p className="text-sm text-muted">Cargando reportes…</p>
      )}
    </div>
  )
}

function Resumen({ datos }: { datos: DatosReportes }) {
  const { totalVendido, cantidadPedidos, ticketPromedio } = datos.resumen
  const tarjetas = [
    { titulo: 'Total vendido', valor: formatear(totalVendido, 'precio') },
    { titulo: 'Pedidos pagados', valor: formatear(cantidadPedidos, 'numero') },
    { titulo: 'Ticket promedio', valor: formatear(ticketPromedio, 'precio') },
  ]

  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {tarjetas.map((tarjeta) => (
        <div key={tarjeta.titulo} className="rounded-3xl bg-surface p-5 shadow-sm">
          <dt className="text-sm text-muted">{tarjeta.titulo}</dt>
          <dd className="mt-1 text-2xl font-semibold text-text tabular-nums">{tarjeta.valor}</dd>
        </div>
      ))}
    </dl>
  )
}

interface PestanasProps {
  datos: DatosReportes
  filtros: Filtros
  agrupacion: Agrupacion
  contexto: ContextoDescarga
  // Falso mientras se cargan otros filtros: lo que se ve todavía es lo anterior.
  descargasHabilitadas: boolean
}

function Pestanas({ datos, filtros, agrupacion, contexto, descargasHabilitadas }: PestanasProps) {
  const [elegida, setElegida] = useState<IdSeccion>('ventas')
  const [busqueda, setBusqueda] = useState('')
  const [idEmpleado, setIdEmpleado] = useState<number | null>(null)
  const [busquedaRetiros, setBusquedaRetiros] = useState('')
  const [idResponsableRetiro, setIdResponsableRetiro] = useState<number | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const actual = SECCIONES.find((seccion) => seccion.id === elegida) ?? SECCIONES[0]
  // Si el elegido no aparece en el período nuevo, se vuelve a mostrar a todos.
  const empleados = empleadosDe(datos.pedidos)
  const empleado = empleados.find((persona) => persona.idUsuario === idEmpleado) ?? null
  const pedidosDelEmpleado = empleado ? pedidosDeEmpleado(datos.pedidos, empleado.idUsuario) : datos.pedidos
  const pedidosVisibles = buscarPedidos(pedidosDelEmpleado, busqueda)
  const responsablesRetiros = [...new Map((datos.retiros ?? []).map(r => [r.idUsuario, r.responsable])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'))
  const responsableRetiro = responsablesRetiros.find(([id]) => id === idResponsableRetiro)
  const retirosVisibles = buscarRetiros(datos.retiros ?? [], busquedaRetiros, responsableRetiro?.[0] ?? null)
  const datosVisibles = actual.id === 'pedidos' ? { ...datos, pedidos: pedidosVisibles }
    : actual.id === 'caja' ? { ...datos, retiros: retirosVisibles } : datos
  // Lo que se filtró en el detalle: va en el encabezado y en el nombre de las descargas.
  const filtroDetalle = [
    empleado ? `Empleado: ${empleado.nombre}` : '',
    busqueda.trim() ? `Búsqueda: ${busqueda.trim()}` : '',
  ].filter(Boolean).join(' · ')
  const filtroRetiros = [responsableRetiro ? `Responsable: ${responsableRetiro[1]}` : '', busquedaRetiros.trim() ? `Búsqueda de retiros: ${busquedaRetiros.trim()}` : ''].filter(Boolean).join(' · ')
  const contextoDescarga = actual.id === 'pedidos' && filtroDetalle ? { ...contexto, filtroPedidos: filtroDetalle }
    : actual.id === 'caja' && filtroRetiros ? { ...contexto, filtroRetiros } : contexto
  const tablas = tablasDeSeccion(actual, datosVisibles, agrupacion)
  const detalle = PESTANAS.find((pestana) => pestana.id === 'pedidos')!
  const sinDatos = tablas.length === 0

  return (
    <section className="flex flex-col gap-5 rounded-3xl bg-surface p-5 shadow-sm">
      <div className="flex min-w-0 flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Reportes" className="flex min-w-0 gap-2 overflow-x-auto overflow-y-hidden">
          {SECCIONES.map((seccion) => {
            const seleccionada = seccion.id === actual.id
            return (
              <button
                key={seccion.id}
                id={`pestana-${seccion.id}`}
                type="button"
                role="tab"
                aria-selected={seleccionada}
                aria-controls="panel-reporte"
                onClick={() => setElegida(seccion.id)}
                className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${seleccionada ? 'border-accent bg-accent text-on-brand' : 'border-border text-muted hover:text-text'}`}
              >
                {seccion.titulo}
              </button>
            )
          })}
        </div>
        <div className="shrink-0 self-end sm:self-auto">
          <ExportarReporte
            datos={datosVisibles}
            titulo={actual.titulo}
            tablas={tablas}
            agrupacion={agrupacion}
            contexto={contextoDescarga}
            deshabilitado={!descargasHabilitadas}
            obtenerImagenesGraficos={() => imagenesDe(panel.current)}
          />
        </div>
      </div>
      {actual.id === 'pedidos' && (
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative min-w-0 flex-1 sm:max-w-lg">
            <label className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 focus-within:border-accent">
              <Search className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <span className="sr-only">Buscar pedidos por producto, cliente, empleado, número o sucursal</span>
              <input
                type="search"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Producto, cliente, empleado o N.º de pedido"
                aria-describedby="alcance-busqueda-pedidos"
                className="min-w-0 w-full bg-transparent pr-6 text-sm text-text outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
              />
            </label>
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
                title="Limpiar búsqueda"
                className="absolute inset-y-0 right-1 my-auto inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-bg hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <p role="status" className="sr-only shrink-0 text-xs text-muted sm:not-sr-only">
            {pedidosVisibles.length} de {datos.pedidos.length} pedidos
          </p>
          <p id="alcance-busqueda-pedidos" className="sr-only">La búsqueda y el empleado filtran el detalle y sus descargas. Los totales corresponden al período completo.</p>
        </div>
      )}

      <div ref={panel} role="tabpanel" id="panel-reporte" aria-labelledby={`pestana-${actual.id}`} className="flex flex-col gap-5">
        {actual.id === 'pedidos' && empleados.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted">Empleado</span>
              <select
                value={empleado?.idUsuario ?? ''}
                onChange={(evento) => setIdEmpleado(evento.target.value ? Number(evento.target.value) : null)}
                aria-describedby="alcance-busqueda-pedidos"
                className="cursor-pointer rounded-full border border-border bg-surface px-4 py-2 text-sm text-text outline-none focus:border-accent"
              >
                <option value="">Todos</option>
                {empleados.map((persona) => <option key={persona.idUsuario} value={persona.idUsuario}>{persona.nombre}</option>)}
              </select>
            </label>
            {empleado && <p className="text-sm text-muted">{resumenDeEmpleado(pedidosDelEmpleado, empleado.idUsuario)}</p>}
          </div>
        )}
        {sinDatos && actual.id !== 'caja' ? (
          <p className="text-sm text-muted">
            {actual.id === 'pedidos'
              ? datos.pedidos.length > 0 ? 'No hay pedidos que coincidan con los filtros.' : 'No hay pedidos registrados en este período.'
              : 'No hay pedidos pagados en este período.'}
          </p>
        ) : (
          <>
            {actual.id === 'ventas' && <VistaVentas datos={datos} agrupacion={agrupacion} filtros={filtros} />}
            {actual.id === 'productos' && <VistaProductos datos={datos} />}
            {actual.id === 'compras' && <VistaCompras datos={datos} agrupacion={agrupacion} />}
            {actual.id === 'pedidos' && (
              <TablaReporte columnas={detalle.columnas} filas={tablas[0].filas} compacta soloColumnas={COLUMNAS_DETALLE_VISIBLES} />
            )}
            {actual.id === 'caja' && <>
              <section className="flex flex-col gap-3" aria-labelledby="titulo-aperturas-cierres">
                <h2 id="titulo-aperturas-cierres" className="text-lg font-semibold">Aperturas y cierres</h2>
                {datos.turnos.length ? <VistaCaja turnos={datos.turnos} /> : <p className="text-sm text-muted">No se abrió ninguna caja en este período.</p>}
              </section>
              <section className="mt-4 flex flex-col gap-3 border-t border-border pt-5" aria-labelledby="titulo-retiros-reporte">
                <h2 id="titulo-retiros-reporte" className="text-lg font-semibold">Retiros de caja</h2>
                <div className="flex flex-wrap gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-border px-4 py-2 text-sm">
                    <Search className="size-4 shrink-0 text-muted" />
                    <span className="sr-only">Buscar retiros por motivo, responsable, caja o sucursal</span>
                    <input type="search" value={busquedaRetiros} onChange={e => setBusquedaRetiros(e.target.value)} placeholder="Motivo, responsable, caja o sucursal" className="min-w-0 w-full bg-transparent outline-none" />
                  </label>
                  <label className="flex items-center gap-2 text-sm">Responsable
                    <select value={responsableRetiro?.[0] ?? ''} onChange={e => setIdResponsableRetiro(e.target.value ? Number(e.target.value) : null)} className="rounded-full border border-border bg-surface px-4 py-2">
                      <option value="">Todos</option>
                      {responsablesRetiros.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
                    </select>
                  </label>
                </div>
                <p className="text-sm text-muted">{retirosVisibles.length} retiros · Total: {formatear(retirosVisibles.reduce((suma, r) => suma + r.monto, 0), 'precio')}</p>
                {retirosVisibles.length ? <TablaReporte columnas={PESTANAS.find(p => p.id === 'retiros')!.columnas} filas={PESTANAS.find(p => p.id === 'retiros')!.filas(datosVisibles, agrupacion)} />
                  : <p className="text-sm text-muted">{datos.retiros?.length ? 'No hay retiros que coincidan con los filtros.' : 'No hay retiros registrados en este período.'}</p>}
              </section>
            </>}
          </>
        )}
      </div>
    </section>
  )
}
