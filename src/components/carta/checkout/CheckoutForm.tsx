'use client'

import { CotizadorDelivery, useCotizacionDelivery } from '@/components/pedidos/CotizadorDelivery'
import { CampoDireccionDelivery } from '@/components/pedidos/CampoDireccionDelivery'

// Checkout del menú digital: datos de contacto, entrega y pago, y envío a POST /api/pedidos.
// Las reglas de los campos son las mismas que valida el servidor (lib/pedidos/pedidos-validacion),
// con los mismos mensajes; igual el servidor es el que decide. Al crearse el pedido, el
// formulario se reemplaza por la confirmación (PedidoConfirmado) en esta misma página.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Banknote, Bike, ChevronDown, Info, Landmark, Plus, ShoppingBag } from '@/components/icons'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useCarrito, useHidratado, type ItemCarrito, type ProductoCarrito } from '@/lib/pedidos/carrito'
import {
  DIGITOS_TELEFONO, ErrorPedido, MAX_DIRECCION, MAX_NOMBRE_CLIENTE, MAX_REFERENCIAS, MENSAJE_DIRECCION,
  MENSAJE_ELEGIR_DIRECCION, MENSAJE_NOMBRE, MENSAJE_REFERENCIAS, MENSAJE_TELEFONO, MIN_DIRECCION,
  filtrarNombreEscrito, filtrarTelefonoEscrito, limpiarReferencias, nombreClienteValido, validarPedidoOnline,
  type MetodoPagoOnline, type TipoEntregaOnline,
} from '@/lib/pedidos/pedidos-validacion'
import { formatearPrecio } from '@/lib/utils/precio'
import { whatsappValido } from '@/lib/sucursales/sucursales-validacion'
import { separarDireccion } from '@/lib/sucursales/radio-delivery'
import { textoProductos } from '@/components/carta/compartidos/BarraCarrito'
import { PedidoConfirmado, type PedidoCreado } from './PedidoConfirmado'

export type SucursalCheckout = {
  nombre: string
  direccion: string
  localidad: string
  provincia: string
  whatsapp: string | null
  ofreceRetiro: boolean
  ofreceDelivery: boolean
  deliveryConfigurado: boolean
  localidadesDelivery: { idLocalidad: number; nombre: string }[]
}

type Campo = 'nombre' | 'telefono' | 'tipoEntrega' | 'direccion' | 'idLocalidad' | 'referencias' | 'metodoPago'
type Errores = Partial<Record<Campo, string>>

const MENSAJE_SIN_CONEXION = 'No pudimos enviar tu pedido. Revisá tu conexión e intentá de nuevo.'

const soloDigitos = (texto: string) => texto.trim().replace(/[\s\-()]/g, '')

// `aceptaTransferencia` es solo un booleano: los datos de la cuenta no viajan a esta
// página, llegan en la respuesta del pedido ya creado.
export function CheckoutForm({ slug, sucursal, aceptaTransferencia, productos }: {
  slug: string
  sucursal: SucursalCheckout
  aceptaTransferencia: boolean
  productos: ProductoCarrito[]
}) {
  const router = useRouter()
  const carrito = useCarrito(slug)
  const { reconciliar } = carrito
  const hidratado = useHidratado()

  const entregasOfrecidas = [
    ...(sucursal.ofreceRetiro ? ['retiro' as const] : []),
    ...(sucursal.ofreceDelivery ? ['delivery' as const] : []),
  ]
  // Dónde se retira: "Belgrano 123, Avellaneda, Buenos Aires".
  const direccionRetiro = [sucursal.direccion, sucursal.localidad, sucursal.provincia].filter(Boolean).join(', ')

  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  // Con una sola forma de entrega (o de pago) no hay nada que elegir: queda fija.
  const [tipoEntrega, setTipoEntrega] = useState<TipoEntregaOnline | null>(
    entregasOfrecidas.length === 1 ? entregasOfrecidas[0] : null,
  )
  const [direccion, setDireccion] = useState('')
  const [referencias, setReferencias] = useState('')
  const [conIndicaciones, setConIndicaciones] = useState(false)
  const cotizador = useCotizacionDelivery(direccion, slug)
  const recargoDelivery = tipoEntrega === 'delivery' ? cotizador.cotizacion?.recargoDelivery ?? null : 0
  const totalConEnvio = Math.round((carrito.total + (recargoDelivery ?? 0)) * 100) / 100
  const [metodoPago, setMetodoPago] = useState<MetodoPagoOnline | null>(aceptaTransferencia ? null : 'efectivo')
  const [errores, setErrores] = useState<Errores>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [pedido, setPedido] = useState<PedidoCreado | null>(null)

  const refError = useRef<HTMLDivElement>(null)
  const refConfirmacion = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    reconciliar(productos)
  }, [reconciliar, productos])

  // Sin nada para pedir, de vuelta al carrito (que muestra el aviso si se sacó algo).
  // No aplica con el pedido ya confirmado: ahí el carrito se vacía a propósito.
  const sinItems = hidratado && carrito.items.length === 0 && !pedido
  useEffect(() => {
    if (sinItems) router.replace(`/${slug}/carrito`)
  }, [sinItems, router, slug])

  // La confirmación reemplaza al formulario: se lleva la vista y el foco a su título.
  useEffect(() => {
    if (!pedido) return
    window.scrollTo({ top: 0 })
    refConfirmacion.current?.focus()
  }, [pedido])

  if (pedido) return <PedidoConfirmado pedido={pedido} slug={slug} refTitulo={refConfirmacion} />

  if (!hidratado || sinItems) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">Cargando tu pedido…</span>
        {[0, 1, 2].map((indice) => (
          <div key={indice} className="h-28 animate-pulse rounded-3xl bg-surface motion-reduce:animate-none" />
        ))}
      </div>
    )
  }

  const detalleEfectivo =
    tipoEntrega === 'delivery' ? 'Pagás cuando llega' : tipoEntrega === 'retiro' ? 'Pagás al retirar' : 'Pagás al recibirlo'

  function limpiarError(campo: Campo) {
    if (errores[campo]) setErrores((previos) => ({ ...previos, [campo]: undefined }))
  }

  // Mismas reglas y mensajes que validarPedidoOnline, pero campo por campo.
  function validar(): Errores {
    const encontrados: Errores = {}
    if (!nombreClienteValido(nombre)) encontrados.nombre = MENSAJE_NOMBRE
    if (!whatsappValido(soloDigitos(telefono))) encontrados.telefono = MENSAJE_TELEFONO
    if (!tipoEntrega) encontrados.tipoEntrega = 'Elegí si retirás en el local o pedís delivery.'
    if (tipoEntrega === 'delivery') {
      const direccionLimpia = direccion.trim()
      if (direccionLimpia.length < MIN_DIRECCION || direccionLimpia.length > MAX_DIRECCION) {
        encontrados.direccion = MENSAJE_DIRECCION
      } else if (!cotizador.ubicacion && !separarDireccion(direccionLimpia)) {
        encontrados.direccion = MENSAJE_ELEGIR_DIRECCION
      }
      if (!sucursal.deliveryConfigurado) encontrados.tipoEntrega = 'Esta sucursal todavía no configuró su cobertura de delivery. Consultá al local o elegí retiro si está disponible.'
      if (limpiarReferencias(referencias) === undefined) encontrados.referencias = MENSAJE_REFERENCIAS
    }
    if (!metodoPago) encontrados.metodoPago = 'Elegí cómo vas a pagar: efectivo o transferencia.'
    return encontrados
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    setErrorGeneral(null)

    const encontrados = validar()
    setErrores(encontrados)
    const primero = (Object.keys(encontrados) as Campo[])[0]
    if (primero) {
      // Si el campo es un desplegable, data-campo está en su contenedor: se enfoca su botón.
      const campo = document.querySelector<HTMLElement>(`[data-campo="${primero}"]`)
      const enfocable = campo?.matches('input, select, textarea, button') ? campo : campo?.querySelector<HTMLElement>('button')
      enfocable?.focus()
      return
    }

    if (tipoEntrega === 'delivery' && recargoDelivery === null) {
      mostrarErrorGeneral('Calculá el envío y revisá el total antes de confirmar.')
      return
    }
    const cuerpo = {
      slugSucursal: slug,
      cliente: { nombre: nombre.trim(), telefono: soloDigitos(telefono) },
      tipoEntrega,
      ...(tipoEntrega === 'delivery'
        ? {
            direccion: direccion.trim(),
            ...(cotizador.ubicacion ? { ubicacion: cotizador.ubicacion } : {}),
            recargoDeliveryAceptado: recargoDelivery,
            // Opcionales: vacías no se mandan.
            ...(referencias.trim() ? { referencias: referencias.trim() } : {}),
          }
        : {}),
      metodoPago,
      // La aclaración para la cocina se escribe en el carrito; vacía no se manda.
      ...(carrito.aclaracion.trim() ? { aclaracion: carrito.aclaracion.trim() } : {}),
      // Una línea por combinación; sin variación no se manda idVariacion.
      items: carrito.items.map(({ idProducto, cantidad, idVariacion, extras, aclaracion, combo }) => ({
        idProducto,
        cantidad,
        ...(combo ? { combo } : {}),
        ...(aclaracion ? { aclaracion } : {}),
        ...(idVariacion !== null ? { idVariacion } : {}),
        ...(extras.length > 0 ? { extras: extras.map((extra) => extra.idExtra) } : {}),
      })),
    }

    // Última revisión con el mismo validador que la API (topes de ítems, etc.).
    try {
      validarPedidoOnline(cuerpo)
    } catch (error) {
      mostrarErrorGeneral(error instanceof ErrorPedido ? error.message : MENSAJE_SIN_CONEXION)
      return
    }

    setEnviando(true)
    try {
      const respuesta = await fetch('/api/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
      })
      const datos = (await respuesta.json().catch(() => null)) as
        | { pedido?: PedidoCreado; error?: string; productosNoDisponibles?: unknown }
        | null

      if (respuesta.status === 201 && datos?.pedido) {
        // Primero la confirmación y después vaciar: así no se dispara la vuelta al carrito.
        setPedido(datos.pedido)
        carrito.vaciar()
        return
      }
      // Incluye las líneas cuya variación o algún extra ya no está: se sacan todas las
      // líneas de esos productos (el 409 trae ids de producto).
      if (respuesta.status === 409 && Array.isArray(datos?.productosNoDisponibles)) {
        const ids = datos.productosNoDisponibles.filter((id): id is number => typeof id === 'number')
        carrito.quitarProductos(ids)
        mostrarErrorGeneral(
          `${datos.error ?? 'Algunos productos ya no están disponibles.'} Los sacamos de tu carrito: revisá el resumen y confirmá de nuevo.`,
        )
        return
      }
      if (tipoEntrega === 'delivery') cotizador.invalidar()
      mostrarErrorGeneral(datos?.error ?? MENSAJE_SIN_CONEXION)
    } catch {
      mostrarErrorGeneral(MENSAJE_SIN_CONEXION)
    } finally {
      setEnviando(false)
    }
  }

  function mostrarErrorGeneral(mensaje: string) {
    setErrorGeneral(mensaje)
    // role="alert" lo anuncia; además se lleva la vista hasta el mensaje.
    requestAnimationFrame(() => refError.current?.scrollIntoView({ block: 'center' }))
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_20rem] lg:items-start">
      <ResumenPedido
        items={carrito.items}
        total={carrito.total}
        recargoDelivery={recargoDelivery}
        delivery={tipoEntrega === 'delivery'}
        cantidadTotal={carrito.cantidadTotal}
        aclaracion={carrito.aclaracion.trim()}
        slug={slug}
      />

      <form onSubmit={enviar} noValidate className="flex flex-col gap-5 lg:order-first" aria-busy={enviando}>
        <Seccion titulo="Tus datos">
          <Input
            id="checkout-nombre"
            data-campo="nombre"
            label="Nombre"
            autoComplete="name"
            placeholder="Ej: María López"
            maxLength={MAX_NOMBRE_CLIENTE}
            value={nombre}
            onChange={(evento) => { setNombre(filtrarNombreEscrito(evento.target.value)); limpiarError('nombre') }}
            error={errores.nombre}
            className="min-h-12 rounded-xl"
          />
          <Input
            id="checkout-telefono"
            data-campo="telefono"
            label="Celular"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="Ej: 1123493023"
            maxLength={DIGITOS_TELEFONO}
            value={telefono}
            onChange={(evento) => { setTelefono(filtrarTelefonoEscrito(evento.target.value)); limpiarError('telefono') }}
            error={errores.telefono}
            className="min-h-12 rounded-xl"
          />
          {!errores.telefono && (
            <p className="-mt-2 text-xs font-normal text-muted">
              Con código de área, sin 0 ni 15. Lo usamos solo para tu pedido.
            </p>
          )}
        </Seccion>

        <Seccion titulo="¿Cómo lo querés recibir?" comoGrupo error={errores.tipoEntrega} idError="error-entrega">
          {entregasOfrecidas.length === 1 ? (
            <OpcionFija
              icono={entregasOfrecidas[0] === 'retiro' ? <ShoppingBag className="size-5" aria-hidden="true" /> : <Bike className="size-5" aria-hidden="true" />}
              titulo={entregasOfrecidas[0] === 'retiro' ? 'Retiro en el local' : 'Delivery'}
              detalle={entregasOfrecidas[0] === 'retiro' ? `Este local solo hace retiro · ${direccionRetiro}` : 'Este local solo hace delivery'}
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Opcion
                nombreGrupo="tipoEntrega"
                campo="tipoEntrega"
                valor="retiro"
                elegido={tipoEntrega === 'retiro'}
                onElegir={() => { setTipoEntrega('retiro'); limpiarError('tipoEntrega') }}
                icono={<ShoppingBag className="size-5" aria-hidden="true" />}
                titulo="Retiro en el local"
                detalle={direccionRetiro}
                idError={errores.tipoEntrega ? 'error-entrega' : undefined}
              />
              <Opcion
                nombreGrupo="tipoEntrega"
                valor="delivery"
                elegido={tipoEntrega === 'delivery'}
                onElegir={() => { setTipoEntrega('delivery'); limpiarError('tipoEntrega') }}
                icono={<Bike className="size-5" aria-hidden="true" />}
                titulo="Delivery"
                detalle="Te lo llevamos"
                idError={errores.tipoEntrega ? 'error-entrega' : undefined}
              />
            </div>
          )}

          {tipoEntrega === 'delivery' && (
            <div className="flex flex-col gap-4 pt-1">
              {!sucursal.deliveryConfigurado && (
                <p className="text-sm text-muted">Esta sucursal todavía no tiene configurada su cobertura de delivery. Consultá al local o elegí retiro si está disponible.</p>
              )}
              <CampoDireccionDelivery
                id="checkout-direccion"
                slug={slug}
                valor={direccion}
                error={errores.direccion}
                maxLength={MAX_DIRECCION}
                confirmada={cotizador.cotizacion !== null}
                onCambiar={(texto) => { setDireccion(texto); limpiarError('direccion') }}
                onElegir={(elegida, ubicacion) => void cotizador.calcular(elegida, ubicacion)}
              />
              <CotizadorDelivery cotizador={cotizador} disabled={enviando || !direccion.trim()} />
              {/* Es opcional: arranca cerrado para no alargar el delivery. */}
              {!conIndicaciones && !referencias && !errores.referencias ? (
                <button
                  type="button"
                  onClick={() => setConIndicaciones(true)}
                  className="flex min-h-12 cursor-pointer items-center gap-3 text-left text-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Plus className="size-5 shrink-0" aria-hidden="true" />
                  Agregar indicaciones para el repartidor
                </button>
              ) : <div className="flex flex-col gap-1">
                <label htmlFor="checkout-referencias" className="text-sm font-medium text-text">
                  Indicaciones para el repartidor (opcional)
                </label>
                <textarea
                  id="checkout-referencias"
                  data-campo="referencias"
                  autoFocus={conIndicaciones}
                  onFocus={() => setConIndicaciones(true)}
                  rows={2}
                  placeholder="Ej: casa de 2 pisos, puerta blanca y ventanas verdes"
                  maxLength={MAX_REFERENCIAS}
                  value={referencias}
                  onChange={(evento) => { setReferencias(evento.target.value); limpiarError('referencias') }}
                  aria-invalid={errores.referencias ? true : undefined}
                  aria-describedby={errores.referencias ? 'checkout-referencias-error' : undefined}
                  className="min-h-12 resize-none rounded-xl border border-border bg-surface px-3 py-2 text-text outline-none focus:border-accent"
                />
                {errores.referencias && (
                  <span id="checkout-referencias-error" className="text-sm text-danger">{errores.referencias}</span>
                )}
              </div>}
            </div>
          )}
        </Seccion>

        <Seccion titulo="¿Cómo vas a pagar?" comoGrupo error={errores.metodoPago} idError="error-pago">
          {aceptaTransferencia ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Opcion
                nombreGrupo="metodoPago"
                campo="metodoPago"
                valor="efectivo"
                elegido={metodoPago === 'efectivo'}
                onElegir={() => { setMetodoPago('efectivo'); limpiarError('metodoPago') }}
                icono={<Banknote className="size-5" aria-hidden="true" />}
                titulo="Efectivo"
                detalle={detalleEfectivo}
                idError={errores.metodoPago ? 'error-pago' : undefined}
              />
              <Opcion
                nombreGrupo="metodoPago"
                valor="transferencia"
                elegido={metodoPago === 'transferencia'}
                onElegir={() => { setMetodoPago('transferencia'); limpiarError('metodoPago') }}
                icono={<Landmark className="size-5" aria-hidden="true" />}
                titulo="Transferencia"
                detalle="Con alias"
                idError={errores.metodoPago ? 'error-pago' : undefined}
              />
            </div>
          ) : (
            <OpcionFija
              icono={<Banknote className="size-5" aria-hidden="true" />}
              titulo="Efectivo"
              detalle={detalleEfectivo}
            />
          )}

          {/* Los datos para transferir se muestran recién con el pedido creado (en
              PedidoConfirmado, desde la respuesta del POST): así nadie paga un pedido que
              después falla al confirmarse. */}
          {metodoPago === 'transferencia' && aceptaTransferencia && (
            // Es una ayuda, no una advertencia: sin caja ni color.
            <p className="flex items-start gap-2 text-sm font-normal text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Después de confirmar te mostramos los datos para transferir.
            </p>
          )}
        </Seccion>

        {errorGeneral && (
          <div ref={refError} role="alert" className="rounded-2xl border border-danger/30 bg-surface p-4 text-sm text-danger">
            {errorGeneral}
          </div>
        )}

        {/* Se puede tocar aunque falte calcular el envío: así la validación marca en rojo el campo que falta. */}
        <Button type="submit" variant="acento" tamano="grande" disabled={enviando} className="shadow-lg">
          {enviando ? 'Enviando tu pedido…' : recargoDelivery === null ? 'Confirmar pedido' : `Confirmar pedido · ${formatearPrecio(totalConEnvio)}`}
        </Button>
        {recargoDelivery === null && (
          <p className="-mt-3 text-center text-sm font-normal text-muted">Elegí tu dirección para saber el costo del envío.</p>
        )}
      </form>
    </div>
  )
}

function Seccion({ titulo, comoGrupo = false, error, idError, children }: {
  titulo: string
  comoGrupo?: boolean
  error?: string
  idError?: string
  children: ReactNode
}) {
  const clase = 'flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-sm'
  if (!comoGrupo) {
    return (
      <section className={clase}>
        <h2 className="font-semibold">{titulo}</h2>
        {children}
      </section>
    )
  }
  // Las opciones (radios) van en un fieldset: el lector de pantalla lee la pregunta.
  return (
    <fieldset className={clase}>
      <legend className="float-left mb-4 w-full font-semibold">{titulo}</legend>
      {children}
      {error && <p id={idError} className="text-sm text-danger">{error}</p>}
    </fieldset>
  )
}

const claseTarjetaOpcion = 'flex min-h-16 items-center gap-3 rounded-2xl border-2 p-4 text-left'

// Radio nativo (accesible y con teclado) vestido de tarjeta.
function Opcion({ nombreGrupo, campo, valor, elegido, onElegir, icono, titulo, detalle, idError }: {
  nombreGrupo: string
  campo?: Campo
  valor: string
  elegido: boolean
  onElegir: () => void
  icono: ReactNode
  titulo: string
  detalle: string
  idError?: string
}) {
  return (
    <label
      className={`${claseTarjetaOpcion} cursor-pointer transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
        elegido ? 'border-accent bg-accent-soft/50' : 'border-border hover:border-accent/50'
      }`}
    >
      <input
        type="radio"
        name={nombreGrupo}
        value={valor}
        checked={elegido}
        onChange={onElegir}
        data-campo={campo}
        aria-describedby={idError}
        className="sr-only"
      />
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${elegido ? 'bg-brand text-on-brand' : 'bg-bg text-muted'}`}>
        {icono}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{titulo}</span>
        <span className="text-sm font-normal text-muted">{detalle}</span>
      </span>
    </label>
  )
}

function OpcionFija({ icono, titulo, detalle }: { icono: ReactNode; titulo: string; detalle: string }) {
  return (
    <div className={`${claseTarjetaOpcion} border-accent bg-accent-soft/50`}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand">{icono}</span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{titulo}</span>
        <span className="text-sm font-normal text-muted">{detalle}</span>
      </span>
    </div>
  )
}

function ResumenPedido({ items, total, cantidadTotal, aclaracion, slug, recargoDelivery, delivery }: {
  items: ItemCarrito[]
  total: number
  cantidadTotal: number
  recargoDelivery: number | null
  delivery: boolean
  aclaracion: string
  slug: string
}) {
  // En celular arranca plegado, para que el formulario quede a la vista. En pantallas
  // anchas va al costado, siempre abierto.
  const [abierto, setAbierto] = useState(false)
  const textoTotal = recargoDelivery === null ? `${formatearPrecio(total)} + envío` : formatearPrecio(total + recargoDelivery)
  return (
    <aside aria-labelledby="titulo-resumen" className="flex flex-col gap-3 rounded-3xl bg-surface p-5 shadow-sm lg:sticky lg:top-20">
      <button
        type="button"
        onClick={() => setAbierto((valor) => !valor)}
        aria-expanded={abierto}
        className="flex cursor-pointer items-center justify-between gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent lg:hidden"
      >
        <span className="flex min-w-0 flex-col">
          <span className="font-semibold">Tu pedido</span>
          <span className="text-sm font-normal text-accent">{abierto ? 'Ocultar detalle' : 'Ver detalle'} · {textoProductos(cantidadTotal)}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="font-semibold tabular-nums">{textoTotal}</span>
          <ChevronDown className={`size-5 text-muted ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
        </span>
      </button>

      <div className={`${abierto ? 'flex' : 'hidden'} flex-col gap-3 lg:flex`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="titulo-resumen" className="font-semibold max-lg:sr-only">Tu pedido</h2>
          <Link href={`/${slug}/carrito`} className="ml-auto rounded-full px-2 py-1 text-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
            Editar
          </Link>
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {items.map((item) => (
            <li key={item.clave} className="flex justify-between gap-3">
              <span className="min-w-0 font-normal">
                <span className="tabular-nums">{item.cantidad}×</span> {item.nombre}
                {/* Uno por renglón: en una sola frase los extras se cortan y cuesta leerlos. */}
                {[item.variacion, ...(item.componentes ?? []).map((c) => c.texto), ...item.extras.map((extra) => `+ ${extra.nombre}`)].filter(Boolean).map((opcion, indice) => (
                  <span key={indice} className="block break-words text-xs text-muted">{opcion}</span>
                ))}
                {item.aclaracion && <span className="block break-words text-xs">“{item.aclaracion}”</span>}
              </span>
              <span className="tabular-nums">{formatearPrecio(item.precioUnitario * item.cantidad)}</span>
            </li>
          ))}
        </ul>
        {aclaracion && (
          <p className="rounded-2xl bg-bg px-3 py-2 text-sm font-normal break-words">
            <span className="block text-xs text-muted">Aclaración para todo el pedido</span>
            {aclaracion}
          </p>
        )}
        {delivery && (
          <div className="flex flex-col gap-1 text-sm" aria-live="polite">
            <p className="flex justify-between"><span>Subtotal</span><span>{formatearPrecio(total)}</span></p>
            <p className="flex justify-between">
              <span>Envío</span>
              {recargoDelivery === 0
                ? <span className="font-semibold text-success">Gratis</span>
                : <span>{recargoDelivery === null ? 'Por calcular' : formatearPrecio(recargoDelivery)}</span>}
            </p>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-border/60 pt-3">
          <span className="text-sm text-muted">Total · {textoProductos(cantidadTotal)}</span>
          <span className="text-xl font-semibold tabular-nums">{textoTotal}</span>
        </div>
      </div>
    </aside>
  )
}
