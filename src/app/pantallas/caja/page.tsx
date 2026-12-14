'use client'

// Pantalla de Caja (pestaña aparte, sin sidebar). Flujo de mostrador:
//   1. Armar el pedido (productos, cliente, tipo de entrega; en delivery también celular,
//      dirección con sugerencias e indicaciones opcionales) → "Cobrar".
//   2. Elegir método de pago (efectivo calcula el vuelto) → "Confirmar pago".
//   3. POST /api/pedidos/caja: el pedido entra PAGADO a Cocina como "recibido", con el
//      número que le da la base, y se imprime el ticket del cliente.

import { claseBotonSecundario, claseBotonTexto } from '@/components/ui/estilos-formulario'
import { ajusteDeFoto } from '@/lib/storage/imagenes-cliente'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft, Banknote, Bike, CircleCheck, Landmark, LockKeyhole, Minus, Plus, Printer, Search, ShoppingBag, Trash2, X,
} from '@/components/icons'
import { SelectorCantidad } from '@/components/carta/compartidos/SelectorCantidad'
import { IconoCategoria } from '@/components/icons/IconoCategoria'
import { Campanita } from '@/components/notificaciones/Campanita'
import { TicketsPedido } from '@/components/pantallas/TicketsPedido'
import { useCotizacionDelivery } from '@/components/pedidos/CotizadorDelivery'
import { VALORES_DELIVERY_VACIOS, type ValoresDelivery } from '@/components/pedidos/CamposDelivery'
import { DatosEntrega } from '@/components/pedidos/DatosEntrega'
import { PastillaSucursal } from '@/components/sucursal/SucursalActiva'
import {
  crearPedidoMostrador,
  cuerpoPedidoCaja,
  type MetodoPagoPantalla,
  type PedidoPantalla,
  type TipoEntregaPantalla,
  type ZonaDelivery,
} from '@/lib/pedidos/pedidos-pantallas'
import {
  ErrorPedido, MAX_ACLARACION, MAX_CANTIDAD_ITEM, MAX_EXTRAS_ITEM, MAX_NOMBRE_CLIENTE,
  claveCombinacion, erroresDatosDelivery, validarPedidoCaja,
} from '@/lib/pedidos/pedidos-validacion'
import { itemsParaPedido } from '@/lib/pedidos/items-pedido'
import { AclaracionLinea } from '@/components/pedidos/AclaracionLinea'
import { CampoAclaracion } from '@/components/pedidos/CampoAclaracion'
import { EntregaCaja } from '@/components/caja/EntregaCaja'
import { SelectorCombo, recargoElegido } from '@/components/combos/SelectorCombo'
import {
  eleccionesIniciales, esParteFija, partePendiente, textosCombo, type EleccionCombo, type GrupoCombo,
} from '@/lib/combos/combos-reglas'
import { CampoMonto, CampoPinCaja } from '@/components/caja/CamposCaja'
import { Casilla } from '@/components/ui/Casilla'
import { Radio } from '@/components/ui/Radio'
import { AperturaCaja, CajaSoloRetiros, CierreCaja } from '@/components/caja/TurnoCaja'
import { RetirosCaja } from '@/components/caja/RetirosCaja'
import { useTurnoCaja } from '@/lib/caja/turnos-cliente'
import { useCobroSinPin } from '@/lib/negocio/useCobroSinPin'

const TODAS = 'Todos'
// Filtro extra, no es una categoría: los que más salieron en la sucursal.
const MAS_VENDIDOS = 'Más vendidos'
const CANTIDAD_MAS_VENDIDOS = 12
// Billetes que circulan en Argentina: atajos del panel de cobro.
const BILLETES = [100, 200, 500, 1000, 2000, 10000, 20000]

const formatoPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

type OpcionCaja = { nombre: string; precioAdicional: number }
type VariacionCaja = OpcionCaja & { idVariacion: number }
type ExtraCaja = OpcionCaja & { idExtra: number }

type ProductoCaja = {
  idProducto: number
  nombre: string
  categoria: string
  // Unidades cobradas en los últimos 30 días.
  vendidos: number
  // URL pública de la foto (Supabase Storage); null si no tiene.
  imagenUrl: string | null
  // Precio de la variación más barata (o el único, si no tiene variaciones).
  precio: number
  // En el orden de su categoría: la primera es la principal.
  variaciones: VariacionCaja[]
  // Los extras activos que admite, por nombre.
  extras: ExtraCaja[]
  // Lo define la categoría.
  permiteAclaraciones: boolean
  // Partes si es un combo.
  combo?: GrupoCombo[]
  disponible: boolean
}

type RespuestaProductosCaja = {
  productos?: ProductoCaja[]
  localidadesDelivery?: ZonaDelivery[]
  error?: string
}

// Una línea por combinación (producto + variación + extras): "Pizza Entera" y
// "Pizza Media + Cheddar" son líneas distintas, igual que en la carta.
type LineaCarrito = {
  // Fija mientras la línea existe: la aclaración se escribe sin que la fila se vuelva a crear.
  id: number
  producto: ProductoCaja
  variacion: VariacionCaja | null
  extras: ExtraCaja[]
  combo: EleccionCombo[]
  aclaracion: string
  cantidad: number
}

type Combinacion = Pick<LineaCarrito, 'producto' | 'variacion' | 'extras' | 'combo'>

function claveDe({ producto, variacion, extras, combo }: Combinacion, aclaracion = '') {
  return claveCombinacion(producto.idProducto, variacion?.idVariacion ?? null, extras.map((extra) => extra.idExtra), aclaracion, combo)
}

function precioUnitario({ producto, variacion, extras, combo }: Combinacion) {
  return producto.precio + (variacion?.precioAdicional ?? 0) + extras.reduce((suma, extra) => suma + extra.precioAdicional, 0)
    + recargoElegido(producto.combo ?? [], combo)
}

// Con variaciones, extras o partes de un combo para elegir, se abre la ventana.
function abreVentana(producto: ProductoCaja) {
  return producto.variaciones.length > 0 || producto.extras.length > 0
    || (producto.combo ?? []).some((grupo) => !esParteFija(grupo))
}

// Sin nada para elegir, tocarla suma uno. Si no, abre la ventana; la tarjeta muestra el
// precio de la principal y qué se puede elegir.
function TarjetaProducto({
  producto,
  bloqueado,
  onElegir,
}: {
  producto: ProductoCaja
  bloqueado: boolean
  onElegir: () => void
}) {
  const principal = producto.variaciones[0] ?? null
  const opciones = producto.variaciones.length === 1 ? '1 opción' : `${producto.variaciones.length} opciones`
  const pista = producto.combo?.length ? 'Combo' : principal ? opciones : producto.extras.length > 0 ? 'Con extras' : null
  return (
    <button
      type="button"
      onClick={onElegir}
      disabled={!producto.disponible || bloqueado}
      aria-haspopup={abreVentana(producto) ? 'dialog' : undefined}
      className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-3xl bg-surface p-3 text-center sm:gap-3 sm:p-4 shadow-sm transition-shadow hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:shadow-sm"
    >
      <span className={`inline-flex items-center gap-1.5 text-xs ${producto.disponible ? 'text-success' : 'text-danger'}`}>
        <span className={`size-1.5 rounded-full ${producto.disponible ? 'bg-success' : 'bg-danger'}`} />
        {producto.disponible ? 'Disponible' : 'Sin stock'}
      </span>
      {producto.imagenUrl ? (
        // Entera (contain): con PNG/WebP de fondo transparente el plato queda "flotando".
        // eslint-disable-next-line @next/next/no-img-element
        <img src={producto.imagenUrl} alt="" loading="lazy" decoding="async" className={`size-24 rounded-2xl ${ajusteDeFoto(producto.imagenUrl)}`} />
      ) : (
        <span className="flex size-20 items-center justify-center rounded-full bg-accent-soft text-accent">
          <IconoCategoria categoria={producto.categoria} className="size-9" strokeWidth={1.5} />
        </span>
      )}
      <span className="flex flex-col gap-0.5">
        <span className="leading-tight">{producto.nombre}</span>
        <span className="text-xs text-muted">{producto.categoria}</span>
      </span>
      <span className="mt-auto flex flex-col items-center">
        <span className="text-lg font-bold">{formatoPrecio.format(precioUnitario({ producto, variacion: principal, extras: [], combo: [] }))}</span>
        {pista && <span className="text-xs text-muted">{pista}</span>}
      </span>
    </button>
  )
}

// Ventana para elegir en Caja. Siempre en el mismo orden, tenga lo que tenga el producto:
// opción (solo si hay dos o más; con una sola queda elegida y se nombra arriba), extras,
// unidades y aclaración; fijo abajo, solo "Agregar" con el total. Cada vez se agrega una
// combinación; para pedir otra opción se vuelve a tocar el producto.
// <dialog> nativo: Esc, la X o tocar el fondo cierran sin agregar.
function ModalProductoCaja({
  producto,
  onAgregar,
  onCerrar,
}: {
  producto: ProductoCaja
  onAgregar: (combinacion: Combinacion, cantidad: number, aclaracion: string) => void
  onCerrar: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const { variaciones } = producto
  // Arranca elegida la principal (la primera).
  const [idVariacion, setIdVariacion] = useState(variaciones[0]?.idVariacion ?? null)
  const [cantidad, setCantidad] = useState(1)
  const [aclaracion, setAclaracion] = useState('')
  const [idExtras, setIdExtras] = useState<number[]>([])
  const grupos = producto.combo ?? []
  const [elecciones, setElecciones] = useState(() => eleccionesIniciales(grupos))
  const [faltaEn, setFaltaEn] = useState<number | null>(null)
  const falta = partePendiente(grupos, elecciones)

  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (!elemento.open) elemento.showModal()
    // El foco arranca en la ventana y no en la X, que quedaría resaltada al abrir.
    elemento.focus()
  }, [])

  const variacion = variaciones.find((opcion) => opcion.idVariacion === idVariacion) ?? null
  const extras = producto.extras.filter((extra) => idExtras.includes(extra.idExtra))
  const combinacion = { producto, variacion, extras, combo: grupos.length > 0 ? elecciones : [] }
  const total = precioUnitario(combinacion) * cantidad
  const topeExtras = idExtras.length >= MAX_EXTRAS_ITEM

  function alternarExtra(idExtra: number) {
    setIdExtras((actuales) => (actuales.includes(idExtra) ? actuales.filter((id) => id !== idExtra) : [...actuales, idExtra]))
  }

  const claseElegible = (elegido: boolean) =>
    `flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2 transition-colors ${elegido ? 'border-accent bg-accent-soft/50' : 'border-border hover:border-accent/50'}`

  return (
    <dialog
      ref={dialogo}
      tabIndex={-1}
      aria-labelledby="titulo-producto-caja"
      onClose={onCerrar}
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) dialogo.current?.close()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-3xl bg-surface p-0 text-text shadow-xl outline-none backdrop:bg-overlay"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="flex items-center gap-3">
            {producto.imagenUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={producto.imagenUrl} alt="" className={`size-14 shrink-0 rounded-xl ${ajusteDeFoto(producto.imagenUrl)}`} />
            ) : (
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                <IconoCategoria categoria={producto.categoria} className="size-6" strokeWidth={1.5} />
              </span>
            )}
            <div>
              <h2 id="titulo-producto-caja" className="text-lg leading-tight font-semibold">{producto.nombre}</h2>
              {/* El precio no se repite acá: está en el botón "Agregar". */}
              <p className="text-sm text-muted">{variaciones.length === 1 ? variaciones[0].nombre : producto.categoria}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogo.current?.close()}
            aria-label="Cerrar"
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-bg hover:text-text"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-4">
          {variaciones.length > 1 && (
            <fieldset>
              <legend className="mb-2 text-sm text-muted">Elegí una opción</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {variaciones.map((opcion) => (
                  <label key={opcion.idVariacion} className={claseElegible(opcion.idVariacion === idVariacion)}>
                    <Radio
                      name="opcion-producto-caja"
                      checked={opcion.idVariacion === idVariacion}
                      onChange={() => setIdVariacion(opcion.idVariacion)}
                    />
                    <span className="min-w-0 flex-1">{opcion.nombre}</span>
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {formatoPrecio.format(precioUnitario({ producto, variacion: opcion, extras: [], combo: [] }))}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <SelectorCombo
            grupos={grupos}
            elecciones={elecciones}
            onCambiar={setElecciones}
            nombreCampos="caja-combo"
            pendiente={falta && falta.grupo.idGrupo === faltaEn ? faltaEn : null}
          />

          {producto.extras.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm text-muted">Extras (opcional)</legend>
              {/* Dos columnas en pantallas anchas: la lista ocupa la mitad de alto. */}
              <div className="grid gap-2 sm:grid-cols-2">
                {producto.extras.map((extra) => {
                  const elegido = idExtras.includes(extra.idExtra)
                  const bloqueado = !elegido && topeExtras
                  return (
                    <label key={extra.idExtra} className={`${claseElegible(elegido)} ${bloqueado ? 'cursor-not-allowed opacity-50' : ''}`}>
                      <Casilla
                        checked={elegido}
                        disabled={bloqueado}
                        onChange={() => alternarExtra(extra.idExtra)}
                      />
                      <span className="min-w-0 flex-1 text-sm leading-tight">{extra.nombre}</span>
                      <span className="shrink-0 text-sm text-muted tabular-nums">+{formatoPrecio.format(extra.precioAdicional)}</span>
                    </label>
                  )
                })}
              </div>
              {topeExtras && producto.extras.length > MAX_EXTRAS_ITEM && (
                <p className="mt-2 text-xs text-muted">Podés elegir hasta {MAX_EXTRAS_ITEM} extras.</p>
              )}
            </fieldset>
          )}

          <div className="flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-border py-2 pr-2 pl-4">
            <span className="font-semibold">Unidades</span>
            <SelectorCantidad
              nombre={producto.nombre}
              cantidad={cantidad}
              onSumar={() => setCantidad((actual) => Math.min(MAX_CANTIDAD_ITEM, actual + 1))}
              onRestar={() => setCantidad((actual) => Math.max(1, actual - 1))}
            />
          </div>

          {producto.permiteAclaraciones && (
            <CampoAclaracion categoria={producto.categoria} valor={aclaracion} onCambiar={setAclaracion} />
          )}
        </div>

        <div className="border-t border-border/60 p-5 pt-4">
          <button
            type="button"
            onClick={() => {
              if (falta) {
                setFaltaEn(falta.grupo.idGrupo)
                document.getElementById(`caja-combo-parte-${falta.grupo.idGrupo}`)?.scrollIntoView({ block: 'center' })
                return
              }
              onAgregar(combinacion, cantidad, aclaracion.trim())
              dialogo.current?.close()
            }}
            className="inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-full bg-brand px-5 py-3.5 text-on-brand transition-colors hover:bg-brand-hover"
          >
            <span>Agregar</span>
            <span className="font-bold tabular-nums">{formatoPrecio.format(total)}</span>
          </button>
        </div>
      </div>
    </dialog>
  )
}

// Línea del carrito. Antes de quitar un producto (tacho, o "−" con cantidad 1) muestra
// una confirmación en el lugar de los controles.
function LineaCarritoItem({
  linea,
  confirmando,
  onSumar,
  onRestar,
  onPedirQuitar,
  onCancelarQuitar,
  onConfirmarQuitar,
  onCambiarAclaracion,
}: {
  onCambiarAclaracion: (texto: string) => void
  linea: LineaCarrito
  confirmando: boolean
  onSumar: () => void
  onRestar: () => void
  onPedirQuitar: () => void
  onCancelarQuitar: () => void
  onConfirmarQuitar: () => void
}) {
  const { producto, variacion, extras, cantidad } = linea
  const detalle = [variacion?.nombre, ...textosCombo(producto.combo ?? [], linea.combo), ...extras.map((extra) => `+ ${extra.nombre}`)].filter(Boolean).join(' · ')

  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-bg p-3">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 leading-tight">
          {producto.nombre}
          {detalle && <span className="block text-xs break-words text-muted">{detalle}</span>}
        </span>
        <span className="shrink-0 font-semibold">{formatoPrecio.format(precioUnitario(linea) * cantidad)}</span>
      </div>

      {confirmando ? (
        <div
          role="alertdialog"
          aria-label={`Confirmar quitar ${producto.nombre}`}
          className="flex flex-col gap-3 rounded-xl bg-surface p-3"
        >
          <p className="text-sm">¿Desea quitar este producto del carrito?</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <button
              type="button"
              onClick={onCancelarQuitar}
              className="cursor-pointer rounded-full border border-border py-2 hover:bg-bg"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onConfirmarQuitar}
              className="cursor-pointer rounded-full bg-danger py-2 text-on-danger hover:opacity-90"
            >
              Confirmar
            </button>
          </div>
        </div>
      ) : (
        // El campo de aclaración, al abrirse, ocupa su propia fila debajo.
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 [&>input]:order-last">
          <div className="flex items-center gap-1 rounded-full bg-surface p-1">
            <button
              type="button"
              onClick={onRestar}
              aria-label={`Quitar una unidad de ${producto.nombre}`}
              className="flex size-10 cursor-pointer items-center justify-center rounded-full hover:bg-bg sm:size-8"
            >
              <Minus className="size-4" />
            </button>
            <span className="w-6 text-center text-sm">{cantidad}</span>
            <button
              type="button"
              onClick={onSumar}
              aria-label={`Agregar una unidad de ${producto.nombre}`}
              className="flex size-10 cursor-pointer items-center justify-center rounded-full hover:bg-bg sm:size-8"
            >
              <Plus className="size-4" />
            </button>
          </div>
          {producto.permiteAclaraciones && (
            <AclaracionLinea producto={producto.nombre} categoria={producto.categoria} valor={linea.aclaracion} onCambiar={onCambiarAclaracion} />
          )}
          <button
            type="button"
            onClick={onPedirQuitar}
            aria-label={`Eliminar ${producto.nombre}`}
            className="ml-auto flex size-8 cursor-pointer items-center justify-center rounded-full text-danger hover:bg-surface"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </li>
  )
}

const opcionesPago = [
  { valor: 'efectivo', texto: 'Efectivo', icono: Banknote },
  { valor: 'transferencia', texto: 'Transferencia', icono: Landmark },
] as const

// Paso de cobro: reemplaza al carrito en el panel derecho hasta confirmar o volver.
function PanelCobro({
  total,
  metodoPago,
  pagaCon,
  enviando,
  error,
  onCambiarMetodo,
  onCambiarPagaCon,
  pin,
  onCambiarPin,
  dividido,
  onCambiarDividido,
  efectivoDividido,
  onCambiarEfectivoDividido,
  onVolver,
  onConfirmar,
}: {
  pin: string
  onCambiarPin: (pin: string) => void
  // Pago dividido: una parte en efectivo y el resto por transferencia.
  dividido: boolean
  onCambiarDividido: (dividido: boolean) => void
  efectivoDividido: string
  onCambiarEfectivoDividido: (digitos: string) => void
  total: number
  metodoPago: MetodoPagoPantalla
  pagaCon: string
  enviando: boolean
  error: string | null
  onCambiarMetodo: (metodo: MetodoPagoPantalla) => void
  onCambiarPagaCon: (valor: string) => void
  onVolver: () => void
  onConfirmar: () => void
}) {
  const montoRecibido = Number(pagaCon)
  const conPuntos = (digitos: string) => digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const faltante = total - montoRecibido
  const efectivoParte = Number(efectivoDividido)
  const divididoValido = efectivoDividido !== '' && efectivoParte > 0 && efectivoParte < total
  const sinPin = useCobroSinPin()
  const pagoValido = (sinPin || /^\d{4}$/.test(pin)) && (dividido
    ? divididoValido
    : metodoPago === 'transferencia' || (pagaCon !== '' && faltante <= 0))

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="rounded-2xl bg-bg p-5 text-center">
        <p className="text-sm text-muted">Total a cobrar</p>
        <p className="mt-1 text-4xl font-bold">{formatoPrecio.format(total)}</p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm">Método de pago</p>
        <div className="grid grid-cols-2 gap-2">
          {opcionesPago.map(({ valor, texto, icono: Icono }) => (
            <button
              key={valor}
              type="button"
              onClick={() => { onCambiarDividido(false); onCambiarMetodo(valor) }}
              aria-pressed={!dividido && metodoPago === valor}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 py-4 text-sm transition-colors ${!dividido && metodoPago === valor ? 'border-accent bg-accent-soft text-text' : 'border-border text-muted hover:text-text'}`}
            >
              <Icono className={`size-6 ${!dividido && metodoPago === valor ? 'text-accent' : ''}`} strokeWidth={1.75} />
              {texto}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onCambiarDividido(!dividido)}
          aria-pressed={dividido}
          className={`cursor-pointer rounded-full border-2 py-2 text-sm transition-colors ${dividido ? 'border-accent bg-accent-soft text-text' : 'border-border text-muted hover:text-text'}`}
        >
          Dividir pago
        </button>
      </div>

      {dividido ? (
        <div className="flex flex-col gap-3">
          <CampoMonto id="dividido-efectivo" etiqueta="En efectivo" valor={efectivoDividido} onCambiar={onCambiarEfectivoDividido} />
          {efectivoDividido !== '' && !divididoValido ? (
            <p role="alert" className="text-sm text-danger">El efectivo tiene que ser menor al total.</p>
          ) : (
            <p className="flex items-baseline justify-between">
              <span className="text-sm">Por transferencia</span>
              <span className="text-lg font-bold">{formatoPrecio.format(divididoValido ? Math.round((total - efectivoParte) * 100) / 100 : total)}</span>
            </p>
          )}
          <p className="rounded-2xl bg-warning-surface p-4 text-sm">Verificá que la transferencia esté acreditada antes de confirmar.</p>
        </div>
      ) : metodoPago === 'efectivo' ? (
        <div className="flex flex-col gap-2">
          <label htmlFor="paga-con" className="text-sm">
            Paga con
          </label>
          {/* Se escribe solo con números y se muestra con puntos de miles: 2000 → 2.000. */}
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg text-muted">$</span>
            <input
              id="paga-con"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={conPuntos(pagaCon)}
              onChange={(e) => onCambiarPagaCon(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9))}
              placeholder={conPuntos(String(total))}
              className="w-full rounded-full border border-border bg-surface py-2.5 pr-4 pl-9 text-lg outline-none focus:border-accent"
            />
          </div>
          {/* Atajos: el pago justo y los billetes que alcanzan (los 3 más cercanos). Un toque completa el campo.
              Si lo ingresado ya supera el total, "Justo" se oculta: ya se muestra el vuelto. */}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {[total, ...BILLETES.filter((billete) => billete >= total).slice(0, 3)]
              .filter((monto, indice, montos) => montos.indexOf(monto) === indice)
              .filter((monto) => !(faltante < 0 && monto === total))
              .map((monto) => {
                const elegido = pagaCon === String(monto)
                return (
                  <button
                    key={monto}
                    type="button"
                    onClick={() => onCambiarPagaCon(String(monto))}
                    aria-pressed={elegido}
                    className={`min-h-11 min-w-20 cursor-pointer rounded-full border-2 px-4 text-sm font-semibold transition-colors ${elegido ? 'border-accent bg-accent-soft text-text' : 'border-border text-muted hover:border-accent hover:text-text'}`}
                  >
                    {monto === total ? 'Justo' : `$ ${conPuntos(String(monto))}`}
                  </button>
                )
              })}
          </div>
          {/* Tres estados, cada uno con su palabra (el color no va solo): falta, justo, vuelto. */}
          {pagaCon !== '' && (faltante === 0 ? (
            <p className="flex items-center justify-between text-success">
              <span className="text-sm">Pago justo</span>
              <CircleCheck className="size-8" />
            </p>
          ) : (
            <p className={`flex items-baseline justify-between ${faltante > 0 ? 'text-sm text-danger' : ''}`}>
              <span className="text-sm">{faltante > 0 ? 'Falta' : 'Vuelto'}</span>
              <span className={`font-bold ${faltante > 0 ? 'text-lg' : 'text-3xl'}`}>{formatoPrecio.format(Math.abs(faltante))}</span>
            </p>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-warning-surface p-4 text-sm">
          Verificá que la transferencia esté acreditada antes de confirmar.
        </p>
      )}

      <div className="mt-auto flex flex-col gap-2">
        {!sinPin && <CampoPinCaja id="cobro-pin" valor={pin} onCambiar={onCambiarPin} etiqueta="Tu PIN (quién cobra)" />}
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-danger/10 p-4 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="grid grid-cols-[auto_1fr] gap-2">
        <button
          type="button"
          onClick={onVolver}
          disabled={enviando}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-5 py-3.5 hover:bg-bg disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowLeft className="size-4" />
          Volver
        </button>
        <button
          type="button"
          onClick={onConfirmar}
          disabled={!pagoValido || enviando}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted"
        >
          <CircleCheck className="size-5" />
          {enviando ? 'Registrando…' : 'Confirmar pago'}
        </button>
      </div>
      <p className="-mt-3 text-center text-xs text-muted">Se envía a cocina e imprime el ticket del cliente.</p>
    </div>
  )
}

type Cobrado = { pedido: PedidoPantalla; pagaCon: number | null }

const MENSAJE_PRODUCTOS_NO_DISPONIBLES =
  'Algunos productos ya no están disponibles y los sacamos del pedido. Revisá el carrito antes de cobrar.'

export default function CajaPage() {
  const [productos, setProductos] = useState<ProductoCaja[]>([])
  // Zonas de delivery de la sucursal: si hay, en un delivery hay que elegir una.
  const [cargandoProductos, setCargandoProductos] = useState(true)
  const [errorProductos, setErrorProductos] = useState('')

  const [categoria, setCategoria] = useState(TODAS)
  const [panelPedido, setPanelPedido] = useState<HTMLElement | null>(null)
  const [pedidoALaVista, setPedidoALaVista] = useState(false)
  useEffect(() => {
    if (!panelPedido) return
    const observador = new IntersectionObserver(([entrada]) => setPedidoALaVista(entrada.isIntersecting))
    observador.observe(panelPedido)
    return () => observador.disconnect()
  }, [panelPedido])
  const [busqueda, setBusqueda] = useState('')
  const [carrito, setCarrito] = useState<LineaCarrito[]>([])
  const [cliente, setCliente] = useState('')
  const [tipoEntrega, setTipoEntrega] = useState<TipoEntregaPantalla>('retiro')
  // Solo se mandan en delivery; se conservan si se vuelve a retiro por error.
  const [entrega, setEntrega] = useState<ValoresDelivery>(VALORES_DELIVERY_VACIOS)
  const cotizador = useCotizacionDelivery(entrega.direccion)
  const [zonaEntrega, setZonaEntrega] = useState<string | null>(null)
  // Línea (id) que espera confirmación antes de salir del carrito.
  const [confirmandoQuitar, setConfirmandoQuitar] = useState<number | null>(null)
  const siguienteId = useRef(1)
  // Aclaración para la cocina, de todo el pedido.
  const [aclaracion, setAclaracion] = useState('')
  const [conNota, setConNota] = useState(false)
  // Producto con variaciones cuya ventana está abierta (null = cerrada).
  const [eligiendo, setEligiendo] = useState<ProductoCaja | null>(null)

  const [cobrando, setCobrando] = useState(false)
  const [metodoPago, setMetodoPago] = useState<MetodoPagoPantalla>('efectivo')
  const [pagaCon, setPagaCon] = useState('')
  const [pin, setPin] = useState('')
  // Emprendedor: no hay pantalla del mostrador, así que el ticket no la menciona.
  const sinMostrador = useCobroSinPin()
  const [dividido, setDividido] = useState(false)
  const [efectivoDividido, setEfectivoDividido] = useState('')
  const turnos = useTurnoCaja()
  const [cerrandoCaja, setCerrandoCaja] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [errorCobro, setErrorCobro] = useState<string | null>(null)
  // Aviso sobre el carrito (por ejemplo, productos que se quedaron sin stock al cobrar).
  const [avisoCarrito, setAvisoCarrito] = useState<string | null>(null)
  // Último pedido cobrado: su ticket queda listo para reimprimir.
  const [ultimoCobrado, setUltimoCobrado] = useState<Cobrado | null>(null)
  // Cada incremento dispara una impresión (después de que el ticket se renderiza).
  const [ordenImpresion, setOrdenImpresion] = useState(0)

  useEffect(() => {
    let paginaActiva = true

    async function cargarProductos() {
      try {
        const respuesta = await fetch('/api/productos/caja', { cache: 'no-store' })
        if (!respuesta.headers.get('content-type')?.includes('application/json')) {
          throw new Error('El servidor devolvió una respuesta inesperada.')
        }
        const datos = await respuesta.json() as RespuestaProductosCaja
        if (!respuesta.ok) throw new Error(datos.error || 'No se pudieron cargar los productos.')
        if (paginaActiva) {
          setProductos(datos.productos ?? [])
        }
      } catch (errorDesconocido) {
        if (paginaActiva) {
          setErrorProductos(
            errorDesconocido instanceof Error
              ? errorDesconocido.message
              : 'No se pudieron cargar los productos.',
          )
        }
      } finally {
        if (paginaActiva) setCargandoProductos(false)
      }
    }

    void cargarProductos()
    return () => {
      paginaActiva = false
    }
  }, [])

  useEffect(() => {
    if (ordenImpresion > 0) window.print()
  }, [ordenImpresion])

  const categorias = useMemo(
    // El chip aparece solo si ya hay ventas para mostrar.
    () => [TODAS, ...(productos.some((producto) => producto.vendidos > 0) ? [MAS_VENDIDOS] : []), ...new Set(productos.map((producto) => producto.categoria))],
    [productos],
  )

  // Primero lo que se puede vender y al final lo que no tiene stock. El orden estable
  // respeta en cada grupo el de la API: por categoría y, dentro de ella, de la A a la Z.
  const masVendidos = productos.filter((producto) => producto.vendidos > 0)
    .sort((a, b) => b.vendidos - a.vendidos)
    .slice(0, CANTIDAD_MAS_VENDIDOS)
  const productosVisibles = (categoria === MAS_VENDIDOS ? masVendidos : productos)
    .filter(
      (producto) =>
        (categoria === TODAS || categoria === MAS_VENDIDOS || producto.categoria === categoria) &&
        producto.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.disponible) - Number(a.disponible))

  const cantidadItems = carrito.reduce((suma, linea) => suma + linea.cantidad, 0)
  // Estimado con los precios en pantalla: el total real lo calcula el servidor al crear el pedido.
  const subtotal = carrito.reduce((suma, linea) => suma + precioUnitario(linea) * linea.cantidad, 0)
  const recargoDelivery = tipoEntrega === 'delivery' ? cotizador.cotizacion?.recargoDelivery ?? null : 0
  const total = Math.round((subtotal + (recargoDelivery ?? 0)) * 100) / 100
  const faltaCliente = cliente.trim() === ''
  const erroresEntrega = tipoEntrega === 'delivery' ? erroresDatosDelivery({ ...entrega, ubicacion: cotizador.ubicacion ?? undefined }) : {}
  const entregaValida = Object.keys(erroresEntrega).length === 0
  const puedeCobrar = carrito.length > 0 && !faltaCliente && entregaValida && recargoDelivery !== null
  // Por qué no se puede cobrar todavía (se muestra debajo del botón).
  const pistaCobro = carrito.length === 0
    ? ''
    : faltaCliente
      ? 'Cargá el nombre del cliente para cobrar.'
      : !entregaValida
        ? 'Completá los datos del delivery para cobrar.'
        : recargoDelivery === null ? 'Calculá el envío antes de cobrar.' : ''

  // Solo se suma a una línea igual con la misma aclaración (tocando la tarjeta llega vacía),
  // para no heredar el "sin cebolla" de otra.
  function agregar(combinacion: Combinacion, cantidad = 1, aclaracion = '') {
    const clave = claveDe(combinacion, aclaracion)
    const id = siguienteId.current++
    setUltimoCobrado(null)
    setAvisoCarrito(null)
    setCarrito((actual) => {
      const igual = actual.find((linea) => claveDe(linea, linea.aclaracion) === clave)
      return igual
        ? actual.map((linea) =>
            linea.id === igual.id
              ? { ...linea, cantidad: Math.min(MAX_CANTIDAD_ITEM, linea.cantidad + cantidad) }
              : linea,
          )
        : [...actual, { ...combinacion, id, aclaracion, cantidad }]
    })
  }

  function cambiarLinea(id: number, cambio: (linea: LineaCarrito) => Partial<LineaCarrito>) {
    setCarrito((actual) => actual.map((linea) => (linea.id === id ? { ...linea, ...cambio(linea) } : linea)))
  }

  // Sin nada para elegir se suma directo; con variaciones o extras se abre la ventana.
  function elegir(producto: ProductoCaja) {
    if (abreVentana(producto)) setEligiendo(producto)
    else agregar({ producto, variacion: null, extras: [], combo: eleccionesIniciales(producto.combo ?? []) })
  }

  // Si queda en 0 no se borra directo: se pide confirmación.
  function restar({ id, cantidad }: LineaCarrito) {
    if (cantidad <= 1) {
      setConfirmandoQuitar(id)
      return
    }
    cambiarLinea(id, (linea) => ({ cantidad: linea.cantidad - 1 }))
  }

  function confirmarQuitar(id: number) {
    setCarrito((actual) => actual.filter((linea) => linea.id !== id))
    setConfirmandoQuitar(null)
  }

  function empezarCobro() {
    if (!puedeCobrar) return
    setConfirmandoQuitar(null)
    setMetodoPago('efectivo')
    setPagaCon('')
    setPin('')
    setDividido(false)
    setEfectivoDividido('')
    setErrorCobro(null)
    setCobrando(true)
  }

  async function confirmarPago() {
    if (enviando || recargoDelivery === null || !turnos.caja) return
    const parteEfectivo = Number(efectivoDividido)
    const datos = {
      cliente,
      tipoEntrega,
      metodoPago: dividido ? ('efectivo' as const) : metodoPago,
      idCaja: turnos.caja.idCaja,
      pin,
      ...(dividido
        ? {
            pagos: [
              { metodo: 'efectivo' as const, monto: parteEfectivo },
              { metodo: 'transferencia' as const, monto: Math.round((total - parteEfectivo) * 100) / 100 },
            ],
          }
        : {}),
      aclaracion,
      items: itemsParaPedido(carrito.map((linea) => ({
        idProducto: linea.producto.idProducto,
        cantidad: linea.cantidad,
        ...(linea.variacion ? { idVariacion: linea.variacion.idVariacion } : {}),
        ...(linea.extras.length > 0 ? { extras: linea.extras.map((extra) => extra.idExtra) } : {}),
        ...(linea.combo.length > 0 ? { combo: linea.combo } : {}),
        ...(linea.aclaracion.trim() ? { aclaracion: linea.aclaracion.trim() } : {}),
      }))),
      ...(tipoEntrega === 'delivery'
        ? {
            telefono: entrega.telefono,
            direccion: entrega.direccion,
            recargoDeliveryAceptado: recargoDelivery,
            idLocalidad: entrega.idLocalidad ? Number(entrega.idLocalidad) : null,
            ubicacion: cotizador.ubicacion,
            referencias: entrega.referencias,
          }
        : {}),
    }
    // Última revisión con el mismo validador que la API (topes de ítems, etc.).
    try {
      validarPedidoCaja(cuerpoPedidoCaja(datos))
    } catch (error) {
      setErrorCobro(error instanceof ErrorPedido ? error.message : 'Revisá los datos del pedido.')
      return
    }

    setEnviando(true)
    setErrorCobro(null)
    const resultado = await crearPedidoMostrador(datos)
    setEnviando(false)

    if (!resultado.ok) {
      if (tipoEntrega === 'delivery') { cotizador.invalidar(); setCobrando(false) }
      const noDisponibles = resultado.datos.productosNoDisponibles
      if (resultado.estado === 409 && Array.isArray(noDisponibles)) {
        // Se sacan del carrito y se vuelve a armar el pedido: el total cambió.
        setCarrito((actual) => actual.filter((linea) => !noDisponibles.includes(linea.producto.idProducto)))
        setProductos((actuales) => actuales.map((producto) => (
          noDisponibles.includes(producto.idProducto) ? { ...producto, disponible: false } : producto
        )))
        setCobrando(false)
        setAvisoCarrito(MENSAJE_PRODUCTOS_NO_DISPONIBLES)
        return
      }
      // La caja se cerró desde otra pantalla: se vuelve a leer su estado.
      if (resultado.estado === 409) void turnos.recargar()
      setPin('')
      setErrorCobro(resultado.error)
      return
    }

    setUltimoCobrado({ pedido: resultado.pedido, pagaCon: !dividido && metodoPago === 'efectivo' ? Number(pagaCon) : null })
    setPin('')
    setOrdenImpresion((n) => n + 1)
    setCobrando(false)
    setCarrito([])
    setCliente('')
    setAclaracion('')
    setTipoEntrega('retiro')
    setEntrega(VALORES_DELIVERY_VACIOS)
    setZonaEntrega(null)
    setConNota(false)
  }

  if (turnos.cargando) {
    return <p className="p-10 text-center text-muted">Cargando…</p>
  }
  if (!turnos.caja) {
    return <p role="alert" className="p-10 text-center text-muted">Esta sucursal no tiene cajas. Pedile al administrador que cree una.</p>
  }
  if (turnos.soloRetiros) {
    return (
      <CajaSoloRetiros cajas={turnos.cajas} caja={turnos.caja} onElegirCaja={turnos.elegirCaja}>
        <RetirosCaja caja={turnos.caja} onActualizar={() => { void turnos.recargar() }} />
      </CajaSoloRetiros>
    )
  }
  // Mientras se ve el resumen del cierre, el turno todavía figura abierto: así no desaparece.
  if (!turnos.turno) {
    return <AperturaCaja cajas={turnos.cajas} caja={turnos.caja} onElegirCaja={turnos.elegirCaja} onAbrir={turnos.abrir} />
  }

  return (
    <>
      <main className="pagina grid min-h-screen grid-cols-[minmax(0,1fr)] content-start gap-6 bg-bg print:hidden lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="flex min-w-0 flex-col gap-5">
          {/* En celular: título, sucursal y campanita; debajo, los dos botones mitad y mitad. */}
          <header className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">Caja</h1>
            <PastillaSucursal />
            <div className="flex gap-2 max-sm:order-3 max-sm:w-full [&>*]:max-sm:flex-1">
              {turnos.puedeRetirar && <RetirosCaja caja={turnos.caja} onActualizar={() => { void turnos.recargar() }} />}
              <button type="button" onClick={() => setCerrandoCaja(true)} className={claseBotonSecundario}>
                <LockKeyhole className="size-4 text-muted" />
                Cerrar caja
              </button>
            </div>
            <div className="ml-auto max-sm:order-1"><Campanita /></div>
          </header>

          {/* Mismo buscador y mismos chips que Productos; en celular se deslizan de costado. */}
          <div className="flex flex-col gap-3 sm:flex-row-reverse sm:items-start sm:justify-between">
            <label className="control flex w-full items-center gap-2 rounded-full bg-surface px-4 shadow-sm sm:w-64 sm:shrink-0">
              <Search className="size-4 text-muted" />
              <input
                type="search"
                maxLength={100}
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar producto"
                aria-label="Buscar producto"
                className="w-full bg-transparent outline-none placeholder:text-muted"
              />
            </label>
            <div className="fila-filtros min-w-0">
              {categorias.map((nombre) => (
                <button key={nombre} type="button" onClick={() => setCategoria(nombre)}
                  aria-pressed={categoria === nombre} className="filtro-item">
                  {nombre}
                </button>
              ))}
            </div>
          </div>

          {errorProductos ? (
            <p role="alert" className="rounded-3xl bg-surface p-10 text-center text-danger">
              {errorProductos}
            </p>
          ) : cargandoProductos ? (
            <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando productos...</p>
          ) : productosVisibles.length === 0 ? (
            <p className="rounded-3xl bg-surface p-10 text-center text-muted">No hay productos para mostrar.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] sm:gap-4">
              {productosVisibles.map((producto) => (
                <TarjetaProducto
                  key={producto.idProducto}
                  producto={producto}
                  bloqueado={cobrando}
                  onElegir={() => elegir(producto)}
                />
              ))}
            </div>
          )}
        </section>

        {/* En celular el pedido queda debajo de todos los productos: esta barra lo tiene a mano
            y se oculta cuando el pedido ya está en pantalla. */}
        {carrito.length > 0 && !cobrando && !pedidoALaVista && (
          <a href="#nuevo-pedido" className="fixed inset-x-4 bottom-4 z-20 flex min-h-14 items-center justify-between gap-3 rounded-full bg-brand px-6 text-on-brand shadow-lg lg:hidden">
            <span>Ver pedido · {cantidadItems}</span>
            <strong className="font-bold">{formatoPrecio.format(total)}</strong>
          </a>
        )}

        <aside ref={setPanelPedido} id="nuevo-pedido" className="flex scroll-mt-4 flex-col gap-5 rounded-3xl bg-surface p-5 lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
          {/* El número lo asigna la base al registrar el pedido: se ve en la confirmación. */}
          <h2 className="text-lg">
            <strong className="font-bold">Nuevo pedido</strong>
            {cobrando && <span className="text-muted"> · {cliente.trim()}</span>}
          </h2>

          {cobrando ? (
            <PanelCobro
              total={total}
              metodoPago={metodoPago}
              pagaCon={pagaCon}
              enviando={enviando}
              error={errorCobro}
              onCambiarMetodo={setMetodoPago}
              onCambiarPagaCon={setPagaCon}
              pin={pin}
              onCambiarPin={setPin}
              dividido={dividido}
              onCambiarDividido={setDividido}
              efectivoDividido={efectivoDividido}
              onCambiarEfectivoDividido={setEfectivoDividido}
              onVolver={() => setCobrando(false)}
              onConfirmar={() => void confirmarPago()}
            />
          ) : (
            <>
              {/* Un solo scroll para datos, productos y aclaración: el total y Cobrar quedan siempre a la vista. */}
              <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1 pb-1">
              <div className="flex flex-col gap-3">
                <input
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  placeholder="Nombre del cliente"
                  aria-label="Nombre del cliente"
                  maxLength={MAX_NOMBRE_CLIENTE}
                  className="rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent"
                />
                <div className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1 text-sm">
                  {([
                    { valor: 'retiro', texto: 'Para retirar', icono: ShoppingBag },
                    { valor: 'delivery', texto: 'Delivery', icono: Bike },
                  ] as const).map(({ valor, texto, icono: Icono }) => (
                    <button
                      key={valor}
                      type="button"
                      onClick={() => setTipoEntrega(valor)}
                      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full py-2 transition-colors sm:min-h-0 ${tipoEntrega === valor ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'}`}
                    >
                      <Icono className="size-4" />
                      {texto}
                    </button>
                  ))}
                </div>
                {tipoEntrega === 'delivery' && (
                  <EntregaCaja
                    valores={entrega}
                    errores={erroresEntrega}
                    cotizador={cotizador}
                    zona={zonaEntrega}
                    onElegirZona={setZonaEntrega}
                    onCambiar={(campo, valor) => setEntrega((previos) => ({ ...previos, [campo]: valor }))}
                  />
                )}
              </div>

              {avisoCarrito && (
                <p role="alert" className="rounded-2xl bg-warning-surface p-3 text-sm">{avisoCarrito}</p>
              )}

              <ul className="flex flex-col gap-3">
                {carrito.length === 0 &&
                  (ultimoCobrado ? (
                    <li className="flex flex-col items-center gap-3 rounded-2xl bg-bg p-6 text-center text-sm">
                      <CircleCheck className="size-8 text-success" />
                      <p>
                        Pedido <strong>#{ultimoCobrado.pedido.idPedido}</strong> cobrado y enviado a cocina.
                      </p>
                      {ultimoCobrado.pedido.tipoEntrega === 'delivery' && (
                        <DatosEntrega pedido={ultimoCobrado.pedido} />
                      )}
                      <button
                        type="button"
                        onClick={() => setOrdenImpresion((n) => n + 1)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-4 py-2 hover:bg-surface"
                      >
                        <Printer className="size-4" />
                        Reimprimir ticket
                      </button>
                    </li>
                  ) : (
                    <li className="rounded-2xl bg-bg p-6 text-center text-sm text-muted">
                      Tocá un producto para agregarlo.
                    </li>
                  ))}
                {carrito.map((linea) => (
                  <LineaCarritoItem
                    key={linea.id}
                    linea={linea}
                    confirmando={confirmandoQuitar === linea.id}
                    onSumar={() => cambiarLinea(linea.id, (actual) => ({ cantidad: Math.min(MAX_CANTIDAD_ITEM, actual.cantidad + 1) }))}
                    onRestar={() => restar(linea)}
                    onPedirQuitar={() => setConfirmandoQuitar(linea.id)}
                    onCancelarQuitar={() => setConfirmandoQuitar(null)}
                    onConfirmarQuitar={() => confirmarQuitar(linea.id)}
                    onCambiarAclaracion={(aclaracion) => cambiarLinea(linea.id, () => ({ aclaracion }))}
                  />
                ))}
              </ul>

              {carrito.length > 0 && !conNota && !aclaracion && (
                <button type="button" onClick={() => setConNota(true)} className={`${claseBotonTexto} min-h-11 shrink-0 sm:min-h-8`}>
                  <Plus className="size-3.5" />
                  Nota para todo el pedido
                </button>
              )}
              {carrito.length > 0 && (conNota || aclaracion) && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="caja-aclaracion" className="text-sm">Nota para todo el pedido</label>
                  <textarea
                    id="caja-aclaracion"
                    value={aclaracion}
                    autoFocus={conNota}
                    onChange={(e) => setAclaracion(e.target.value)}
                    onBlur={() => { if (!aclaracion.trim()) { setAclaracion(''); setConNota(false) } }}
                    maxLength={MAX_ACLARACION}
                    rows={2}
                    placeholder="Ej: mandar cubiertos"
                    className="w-full resize-none rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent"
                  />
                </div>
              )}
              </div>

              <div className="flex flex-col gap-4 border-t border-border pt-4">
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-sm">Total</p>
                    <p className="text-xs text-muted">
                      {cantidadItems} {cantidadItems === 1 ? 'producto' : 'productos'}
                      {tipoEntrega === 'delivery' && (recargoDelivery === null ? ' · falta el envío' : ` · envío ${formatoPrecio.format(recargoDelivery)}`)}
                    </p>
                  </div>
                  <p className="text-3xl font-bold">{formatoPrecio.format(total)}</p>
                </div>
                <button
                  type="button"
                  onClick={empezarCobro}
                  disabled={!puedeCobrar}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted"
                >
                  <Banknote className="size-5" />
                  Cobrar
                </button>
                {pistaCobro && <p className="-mt-2 text-center text-xs text-muted">{pistaCobro}</p>}
              </div>
            </>
          )}
        </aside>
      </main>

      {cerrandoCaja && (
        <CierreCaja
          caja={turnos.caja}
          porCobrar={turnos.porCobrar}
          onCerrar={turnos.cerrar}
          onSalir={() => { setCerrandoCaja(false); void turnos.recargar() }}
        />
      )}

      {eligiendo && (
        <ModalProductoCaja
          key={eligiendo.idProducto}
          producto={eligiendo}
          onAgregar={agregar}
          onCerrar={() => setEligiendo(null)}
        />
      )}

      {ultimoCobrado && <TicketsPedido pedido={ultimoCobrado.pedido} pagaCon={ultimoCobrado.pagaCon} sinMostrador={sinMostrador} />}
    </>
  )
}
