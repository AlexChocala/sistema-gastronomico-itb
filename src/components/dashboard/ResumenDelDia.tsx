'use client'

// Resumen del día para el Dashboard: indicadores, ventas hora por hora, más vendidos y últimos
// pedidos (los gráficos detallados van en Reportes). Los pedidos salen de usePedidosPantalla()
// (la lista de la sucursal activa, que se actualiza sola); esa lista trae los entregados de las
// últimas 24 horas, así que alcanza para los números de hoy. El horario de hoy y la foto y
// categoría de los productos vienen de /api/dashboard.

import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  Banknote, Bike, CalendarDays, ClipboardList, Clock, ExternalLink, Receipt, ShoppingBag, UtensilsCrossed, Wallet,
  type LucideIcon,
} from '@/components/icons'
import { EstadoConexion } from '@/components/pedidos/EstadoConexion'
import { ESTADO_PEDIDO } from '@/components/pedidos/EtiquetasPedido'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import { GraficoVentasHora } from '@/components/dashboard/GraficoVentasHora'
import { usePedidosPantalla, type PedidoPantalla } from '@/lib/pedidos/pedidos-pantallas'
import { horaDe, horaPico, rangoConVentas, ventasPorHora, type RangoHoras } from '@/lib/dashboard/ventas-por-hora'

const formatoPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

const formatoFecha = new Intl.DateTimeFormat('es-AR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const formatoHora = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' })

function esDeHoy(pedido: PedidoPantalla, hoy: Date) {
  const fecha = new Date(pedido.fecha)
  return (
    fecha.getFullYear() === hoy.getFullYear() &&
    fecha.getMonth() === hoy.getMonth() &&
    fecha.getDate() === hoy.getDate()
  )
}

function Tarjeta({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-surface p-5 shadow-sm ${className}`}>{children}</div>
}

function Indicador({
  titulo,
  valor,
  detalle,
  icono: Icono,
  destacado = false,
}: {
  titulo: string
  valor: string
  detalle: ReactNode
  icono: LucideIcon
  destacado?: boolean
}) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-3xl p-5 shadow-sm ${destacado ? 'bg-brand text-on-brand' : 'bg-surface'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm ${destacado ? 'font-semibold' : 'text-muted'}`}>{titulo}</p>
        <span
          className={`flex size-9 items-center justify-center rounded-full ${destacado ? 'bg-on-brand/20' : 'bg-accent-soft text-accent'}`}
        >
          <Icono className="size-4" />
        </span>
      </div>
      <p className="text-3xl font-bold tracking-tight">{valor}</p>
      {/* En la tarjeta de marca el blanco sobre naranja contrasta poco: sin transparencia y en seminegrita. */}
      <p className={`text-xs ${destacado ? 'font-semibold' : 'text-muted'}`}>{detalle}</p>
    </div>
  )
}

function EncabezadoTarjeta({ titulo, subtitulo }: { titulo: string; subtitulo: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-lg">{titulo}</h2>
      <p className="text-xs text-muted">{subtitulo}</p>
    </div>
  )
}

const sinSuscripcion = () => () => {}

// Lo que trae /api/dashboard: el horario de hoy (null si la sucursal no cargó uno) y la foto
// y categoría de los productos más vendidos.
type DatosExtra = {
  horario: RangoHoras | null
  productos: { idProducto: number; imagenUrl: string | null; categoria: string }[]
}

// `puedeAbrirCaja`: el admin no carga pedidos, así que no ve el acceso a Caja.
export function ResumenDelDia({ nombre, puedeAbrirCaja }: { nombre: string; puedeAbrirCaja: boolean }) {
  const { sucursal } = useSucursalActiva()
  const { pedidos, cargando, error, recargar } = usePedidosPantalla(sucursal?.idSucursal ?? null)
  // "Hoy" y las horas dependen de la zona horaria del navegador: se calculan solo en el
  // cliente para no generar diferencias de hidratación con el render del servidor.
  const enCliente = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  const [extra, setExtra] = useState<DatosExtra | null>(null)

  const hoy = new Date()
  // Los cancelados no cuentan: ni como venta ni como pedido del día.
  const deHoy = pedidos.filter((pedido) => esDeHoy(pedido, hoy) && pedido.estado !== 'cancelado')

  const cobrados = deHoy.filter((pedido) => pedido.estadoPago === 'pagado')
  const ventas = cobrados.reduce((suma, pedido) => suma + pedido.total, 0)
  // Efectivo a cobrar al entregar y transferencias todavía sin confirmar.
  const porCobrar = deHoy
    .filter((pedido) => pedido.estadoPago !== 'pagado')
    .reduce((suma, pedido) => suma + pedido.total, 0)
  const ticketPromedio = cobrados.length > 0 ? ventas / cobrados.length : 0
  const enCurso = deHoy.filter((pedido) => pedido.estado !== 'entregado').length

  const productos = new Map<number, { producto: string; unidades: number }>()
  for (const pedido of deHoy) {
    for (const item of pedido.items) {
      const actual = productos.get(item.idProducto)
      productos.set(item.idProducto, { producto: item.producto, unidades: (actual?.unidades ?? 0) + item.cantidad })
    }
  }
  const masVendidos = [...productos.entries()].sort((a, b) => b[1].unidades - a[1].unidades).slice(0, 5)
  const idsMasVendidos = masVendidos.map(([idProducto]) => idProducto).join(',')

  const ultimos = [...deHoy].sort((a, b) => b.idPedido - a.idPedido).slice(0, 5)

  const idSucursal = sucursal?.idSucursal ?? null
  useEffect(() => {
    if (idSucursal === null) return
    let vigente = true
    fetch(`/api/dashboard?productos=${idsMasVendidos}`, { cache: 'no-store' })
      .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
      .then((datos: DatosExtra | null) => { if (vigente && datos) setExtra(datos) })
      // Sin estos datos el Dashboard se ve igual: el gráfico usa las horas con ventas y los productos van sin foto.
      .catch(() => {})
    return () => { vigente = false }
  }, [idSucursal, idsMasVendidos])

  if (!enCliente || (cargando && !error)) {
    return <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando resumen...</p>
  }

  const rango = rangoConVentas(extra?.horario ?? null, cobrados.map((pedido) => horaDe(pedido.fecha)))
  const valoresPorHora = rango ? ventasPorHora(cobrados, rango) : []
  const pico = rango ? horaPico(valoresPorHora, rango.desde) : null
  const infoProducto = (idProducto: number) => extra?.productos.find((producto) => producto.idProducto === idProducto)

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title">Hola, {nombre.split(' ')[0]}</h1>
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
            <CalendarDays className="size-4" />
            <span className="first-letter:uppercase">{formatoFecha.format(hoy)}</span>
          </p>
        </div>
        {puedeAbrirCaja && (
          <a
            href="/pantallas/caja"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover"
          >
            <Wallet className="size-4" />
            Caja
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </header>

      <EstadoConexion error={error} onReintentar={() => void recargar()} />

      <section aria-label="Indicadores del día" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador
          destacado
          titulo="Ventas del día"
          valor={formatoPrecio.format(ventas)}
          icono={Banknote}
          detalle={`${cobrados.length} ${cobrados.length === 1 ? 'pedido cobrado' : 'pedidos cobrados'}`}
        />
        <Indicador
          titulo="Pedidos"
          valor={String(deHoy.length)}
          icono={ClipboardList}
          detalle={`${enCurso} en curso`}
        />
        <Indicador
          titulo="Ticket promedio"
          valor={formatoPrecio.format(ticketPromedio)}
          icono={Receipt}
          detalle="Sobre los pedidos cobrados"
        />
        <Indicador
          titulo="Por cobrar"
          valor={formatoPrecio.format(porCobrar)}
          icono={Clock}
          detalle="Pedidos con pago pendiente"
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Tarjeta className="lg:col-span-2">
          <EncabezadoTarjeta
            titulo="Ventas por hora"
            subtitulo={pico === null ? 'Todavía no hay ventas cobradas hoy' : `Pico a las ${pico} hs`}
          />
          {rango ? (
            <GraficoVentasHora desde={rango.desde} valores={valoresPorHora} />
          ) : (
            <p className="rounded-2xl bg-bg p-6 text-center text-sm text-muted">Todavía no hay ventas hoy.</p>
          )}
        </Tarjeta>

        <Tarjeta>
          <EncabezadoTarjeta titulo="Más vendidos" subtitulo="Unidades pedidas hoy" />
          {masVendidos.length === 0 ? (
            <p className="rounded-2xl bg-bg p-6 text-center text-sm text-muted">Todavía no hay ventas hoy.</p>
          ) : (
            <ol className="flex flex-col">
              {masVendidos.map(([idProducto, { producto, unidades }]) => {
                const info = infoProducto(idProducto)
                return (
                  <li key={idProducto} className="flex items-center gap-3 border-t border-bg py-3 first:border-t-0 first:pt-0">
                    {info?.imagenUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={info.imagenUrl} alt="" className="size-10 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                        <UtensilsCrossed className="size-4" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{producto}</p>
                      {info && <p className="truncate text-xs text-muted">{info.categoria}</p>}
                    </div>
                    <span className="shrink-0 text-sm text-muted">
                      <span className="font-bold text-text">{unidades}</span> u.
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
        </Tarjeta>
      </div>

      <Tarjeta>
        <EncabezadoTarjeta titulo="Últimos pedidos" subtitulo="Los 5 más recientes del día" />
        {ultimos.length === 0 ? (
          <p className="rounded-2xl bg-bg p-6 text-center text-sm text-muted">Todavía no hay pedidos hoy.</p>
        ) : (
          <ul className="flex flex-col">
            {ultimos.map((pedido) => {
              const Entrega = pedido.tipoEntrega === 'delivery' ? Bike : ShoppingBag
              return (
                <li
                  key={pedido.idPedido}
                  className="flex items-center gap-3 border-t border-bg py-3 first:border-t-0 first:pt-0"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Entrega className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">
                      <strong className="font-bold">#{pedido.idPedido}</strong> · {pedido.cliente}
                    </p>
                    <p className="text-xs text-muted">
                      {formatoHora.format(new Date(pedido.fecha))} ·{' '}
                      {pedido.tipoEntrega === 'delivery' ? 'Delivery' : 'Retiro'}
                      {pedido.origen === 'online' && ' · Online'}
                      {pedido.estadoPago !== 'pagado' && <span className="text-warning"> · Pago pendiente</span>}
                    </p>
                  </div>
                  <span className={`hidden items-center gap-1.5 text-xs sm:inline-flex ${ESTADO_PEDIDO[pedido.estado].color}`}>
                    <span className={`size-1.5 rounded-full ${ESTADO_PEDIDO[pedido.estado].punto}`} />
                    {ESTADO_PEDIDO[pedido.estado].texto}
                  </span>
                  <span className="w-24 shrink-0 text-right font-bold">{formatoPrecio.format(pedido.total)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Tarjeta>
    </div>
  )
}
