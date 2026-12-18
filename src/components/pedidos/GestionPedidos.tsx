'use client'

// Pantalla de Pedidos del panel: seguimiento y cierre de cada pedido.
//
// Cada tarjeta muestra UNA acción principal según cómo se cargó el pedido:
//   Transferencia online  pendiente_pago → "Aceptar pedido" (recién ahí pasa a Cocina)
//   Retiro    listo → "Marcar entregado"
//   Delivery  listo → "Enviar con cadete" → "Marcar entregado"
// Si el cliente cambia de idea, "Cambiar a delivery / retiro" es una acción secundaria
// (solo antes de que salga el pedido), para que un click de más no ensucie los datos.
// Pasar a delivery pide celular y dirección (con sugerencias) en
// la misma tarjeta; pasar a retiro borra dirección, localidad e indicaciones.
//
// Las acciones se ven al instante y el servidor las confirma (ver lib/pedidos/pedidos-pantallas).
// "Deshacer" vuelve el pedido un paso atrás; el servidor lo rechaza si ya cambió.

import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  Banknote, Bike, CheckCheck, ChefHat, CircleCheck, Landmark, MessageCircle, Pencil, RotateCcw, ShoppingBag, X,
  type LucideIcon,
} from '@/components/icons'
import { Buscador } from '@/components/ui/Buscador'
import { BotonPreparacion } from '@/components/pedidos/BotonPreparacion'
import { linkWhatsapp } from '@/lib/sucursales/sucursales-validacion'
import { claseBotonAcento, claseBotonSecundario, claseRelieve } from '@/components/ui/estilos-formulario'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { CotizadorDelivery, useCotizacionDelivery } from '@/components/pedidos/CotizadorDelivery'
import { CamposDelivery, type ValoresDelivery } from '@/components/pedidos/CamposDelivery'
import { DatosEntrega } from '@/components/pedidos/DatosEntrega'
import { EstadoConexion } from '@/components/pedidos/EstadoConexion'
import { EstadoPedidoTexto, EtiquetaEntrega, EtiquetaPago } from '@/components/pedidos/EtiquetasPedido'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import {
  puedeIrACocina,
  usePedidosPantalla,
  type DatosDelivery,
  type PedidoPantalla,
  type ResultadoAccion,
} from '@/lib/pedidos/pedidos-pantallas'
import { puedeCambiarEntrega, puedeCancelar, puedeModificar, textoOpciones } from '@/lib/pedidos/pedidos-estados'
import { ModificarPedido } from '@/components/pedidos/ModificarPedido'
import { ModalPin } from '@/components/caja/ModalPin'
import { useCobroSinPin } from '@/lib/negocio/useCobroSinPin'
import { useTurnoCaja } from '@/lib/caja/turnos-cliente'
import { erroresDatosDelivery } from '@/lib/pedidos/pedidos-validacion'

const formatoPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
})

const formatoHora = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' })
const formatoDia = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short' })

function mismoDia(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// "16:30" si es de hoy, "Ayer · 16:30" o "24 sept · 16:30" si no: sin la fecha, un
// pedido viejo parece del día y no coincide con lo que cuenta el Dashboard.
function cuandoSeCargo(fechaIso: string) {
  const fecha = new Date(fechaIso)
  const hora = formatoHora.format(fecha)
  const hoy = new Date()
  if (mismoDia(fecha, hoy)) return hora
  const ayer = new Date(hoy)
  ayer.setDate(hoy.getDate() - 1)
  return `${mismoDia(fecha, ayer) ? 'Ayer' : formatoDia.format(fecha)} · ${hora}`
}

// En el orden del camino del pedido: cada uno está en una sola pestaña y pasa a la
// siguiente al tocar su botón. Lo que falta cobrar lo dice la tarjeta.
const filtros = [
  {
    // Transferencias online esperando el comprobante: hay que aceptarlas para que se preparen.
    valor: 'por_confirmar',
    texto: 'Por aceptar',
    incluye: (p: PedidoPantalla) => p.estado === 'pendiente_pago',
  },
  {
    valor: 'en_cocina',
    texto: 'Preparando',
    incluye: (p: PedidoPantalla) => puedeIrACocina(p),
  },
  {
    valor: 'por_entregar',
    texto: 'Listos',
    incluye: (p: PedidoPantalla) => p.estado === 'listo' || p.estado === 'enviado',
  },
  {
    valor: 'historial',
    texto: 'Historial',
    incluye: (p: PedidoPantalla) => p.estado === 'entregado' || p.estado === 'cancelado',
  },
] as const

type Filtro = (typeof filtros)[number]['valor']
type FiltroEntrega = 'todas' | 'retiro' | 'delivery'

type Acciones = Pick<
  ReturnType<typeof usePedidosPantalla>,
  'marcarEnPreparacion' | 'marcarListo' | 'marcarEnviado' | 'marcarEntregado' | 'confirmarPago'
>

type AccionPrincipal = {
  texto: string
  icono: LucideIcon
  confirmacion: string
  ejecutar: () => Promise<ResultadoAccion>
  // Entregar con efectivo por cobrar: pide el PIN de quien recibe la plata.
  pideCobro?: boolean
  // Aceptar una transferencia: pide el PIN de quien verifica el pago (salvo en emprendedor).
  pideAceptar?: boolean
  // Paso de preparación: usa el mismo botón que Cocina.
  preparacion?: 'empezar' | 'listo'
}

// Decide el único botón principal de la tarjeta. `null` + `pista` cuando no hay nada
// para hacer desde esta pantalla (por ejemplo, el pedido está en manos de Cocina).
// Mientras se prepara, los dos pasos de Cocina también se pueden hacer desde acá (en
// emprendedor es el único lugar, porque no hay pantalla de Cocina).
function accionPrincipal(
  pedido: PedidoPantalla,
  acciones: Acciones,
): { accion: AccionPrincipal | null; pista: string } {
  const { idPedido, estado, tipoEntrega, estadoPago, metodoPago } = pedido
  const cobraAlEntregar = estadoPago !== 'pagado'

  if (estado === 'entregado' || estado === 'cancelado') return { accion: null, pista: '' }
  // Efectivo online: se cobra al entregar. La transferencia sin confirmar se acepta antes.
  const pideCobro = estadoPago === 'pendiente'

  if (estado === 'pendiente_pago') {
    return {
      accion: {
        texto: 'Aceptar pedido',
        icono: Landmark,
        confirmacion: `Pedido #${idPedido} aceptado. Pasa a Cocina.`,
        ejecutar: () => acciones.confirmarPago(idPedido),
        pideAceptar: true,
      },
      pista: 'Aceptalo cuando te llegue el comprobante por WhatsApp.',
    }
  }

  if (puedeIrACocina(pedido)) {
    const empezando = estado === 'recibido'
    return {
      accion: {
        texto: empezando ? 'Empezar a preparar' : 'Pedido listo',
        icono: ChefHat,
        confirmacion: empezando ? `Pedido #${idPedido} en preparación.` : `Pedido #${idPedido} listo.`,
        ejecutar: () => (empezando ? acciones.marcarEnPreparacion(idPedido) : acciones.marcarListo(idPedido)),
        preparacion: empezando ? 'empezar' : 'listo',
      },
      pista: '',
    }
  }

  if (tipoEntrega === 'retiro') {
    return {
      accion: {
        texto: cobraAlEntregar ? 'Cobrar y entregar' : 'Marcar entregado',
        icono: cobraAlEntregar ? Banknote : CheckCheck,
        confirmacion: `Pedido #${idPedido} entregado en mostrador.`,
        ejecutar: () => acciones.marcarEntregado(idPedido),
        pideCobro,
      },
      pista: cobraAlEntregar ? `Cobrar ${formatoPrecio.format(pedido.total)} en ${metodoPago}.` : '',
    }
  }

  if (estado === 'listo') {
    return {
      accion: {
        texto: 'Enviar con cadete',
        icono: Bike,
        confirmacion: `Pedido #${idPedido} salió con el cadete.`,
        ejecutar: () => acciones.marcarEnviado(idPedido),
      },
      pista: '',
    }
  }

  return {
    accion: {
      texto: cobraAlEntregar ? 'Entregado y cobrado' : 'Marcar entregado',
      icono: CheckCheck,
      confirmacion: `Pedido #${idPedido} entregado por delivery.`,
      ejecutar: () => acciones.marcarEntregado(idPedido),
      pideCobro,
    },
    pista: cobraAlEntregar ? `El cadete cobra ${formatoPrecio.format(pedido.total)} en efectivo.` : '',
  }
}

// "Cambiar a delivery": los mismos datos que pide Caja, dentro de la tarjeta. El celular
// viene cargado si el cliente ya lo había dejado (pedidos online).
function FormularioDelivery({
  pedido,
  guardando,
  onGuardar,
  onCancelar,
}: {
  pedido: PedidoPantalla
  guardando: boolean
  onGuardar: (datos: DatosDelivery) => void
  onCancelar: () => void
}) {
  const [valores, setValores] = useState<ValoresDelivery>({
    telefono: pedido.telefono ?? '',
    direccion: '',
    idLocalidad: '',
    referencias: '',
  })
  const cotizador = useCotizacionDelivery(valores.direccion)
  const errores = erroresDatosDelivery({ ...valores, ubicacion: cotizador.ubicacion ?? undefined })
  const cambiaPago = cotizador.cotizacion !== null && pedido.estadoPago === 'pagado' && cotizador.cotizacion.recargoDelivery !== pedido.recargoDelivery
  const valido = Object.keys(errores).length === 0 && cotizador.cotizacion !== null && !cambiaPago

  return (
    <form
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault()
        if (!valido || guardando) return
        onGuardar({
          recargoDeliveryAceptado: cotizador.cotizacion!.recargoDelivery,
          telefono: valores.telefono,
          direccion: valores.direccion,
          idLocalidad: valores.idLocalidad ? Number(valores.idLocalidad) : null,
          ubicacion: cotizador.ubicacion,
          referencias: valores.referencias,
        })
      }}
      aria-label={`Datos de delivery del pedido #${pedido.idPedido}`}
      className="flex flex-col gap-3 rounded-2xl border border-border p-3"
    >
      <p className="text-sm font-semibold">Pasar a delivery</p>
      <CamposDelivery
        id={`delivery-${pedido.idPedido}`}
        valores={valores}
        errores={errores}
        onCambiar={(campo, valor) => setValores((previos) => ({ ...previos, [campo]: valor }))}
        onElegirDireccion={(direccion, ubicacion) => void cotizador.calcular(direccion, ubicacion)}
      />
      <CotizadorDelivery cotizador={cotizador} disabled={guardando || !valores.direccion.trim()} />
      {cotizador.cotizacion && <p className="text-sm">Nuevo total: {formatoPrecio.format(pedido.total - pedido.recargoDelivery + cotizador.cotizacion.recargoDelivery)}</p>}
      {cambiaPago && <p role="alert" className="text-sm text-danger">Este pedido ya está pagado. No se puede modificar el importe cobrado desde el cambio de entrega.</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancelar} disabled={guardando} className={claseBotonSecundario}>
          Cancelar
        </button>
        <button type="submit" disabled={!valido || guardando} className={claseBotonAcento}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
      {!valido && !cambiaPago && <p className="-mt-1 text-center text-xs text-muted">Completá los datos y calculá el envío para guardar.</p>}
    </form>
  )
}

// Mismo tamaño que el botón principal de la tarjeta: la jerarquía la da el color, no el tamaño.
const claseAccionSecundaria =
  'inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-surface py-3 text-base hover:border-text/30 disabled:cursor-not-allowed disabled:opacity-60 ' + claseRelieve

function TarjetaPedido({
  pedido,
  acciones,
  ocupado,
  editandoEntrega,
  onCambiarEntrega,
  onGuardarDelivery,
  onCancelarEdicion,
  onAccion,
  onCancelarPedido,
  onModificar,
  soloLectura,
}: {
  pedido: PedidoPantalla
  acciones: Acciones
  // Admin: ve el pedido completo, sin botones para cambiarlo.
  soloLectura: boolean
  // Hay una acción de este pedido esperando respuesta del servidor.
  ocupado: boolean
  editandoEntrega: boolean
  onCambiarEntrega: () => void
  onGuardarDelivery: (datos: DatosDelivery) => void
  onCancelarEdicion: () => void
  onAccion: (accion: AccionPrincipal) => void
  onCancelarPedido: () => void
  onModificar: () => void
}) {
  const { accion, pista } = accionPrincipal(pedido, acciones)
  const sePuedeCambiarEntrega = puedeCambiarEntrega(pedido)
  const itemsVisibles = pedido.items.slice(0, 4)
  const hayAccionesSecundarias =
    !soloLectura && !editandoEntrega && (sePuedeCambiarEntrega || puedeModificar(pedido) || puedeCancelar(pedido))
  // En celular el teléfono pasa a ser el botón "WhatsApp", junto a las otras acciones.
  const whatsappComoBoton = hayAccionesSecundarias && Boolean(pedido.telefono)
  const itemsOcultos = pedido.items.length - itemsVisibles.length

  return (
    <article
      className={`flex flex-col gap-4 rounded-3xl bg-surface p-5 shadow-sm ${pedido.estado === 'entregado' ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-lg">{pedido.cliente}</h3>
          {/* En celular no se muestra el origen: no cambia lo que hay que hacer. */}
          <p className="text-xs text-muted">
            {cuandoSeCargo(pedido.fecha)}<span className="max-sm:hidden"> · {pedido.origen === 'online' ? 'Online' : 'Caja'}</span>
          </p>
        </div>
        <span className="shrink-0 text-lg font-bold">#{pedido.idPedido}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <EtiquetaEntrega tipo={pedido.tipoEntrega} />
        <EstadoPedidoTexto estado={pedido.estado} />
      </div>

      <ul className="flex flex-col gap-1.5 text-sm">
        {/* Key por posición: el mismo producto puede venir con otras opciones. */}
        {itemsVisibles.map((item, indice) => {
          const opciones = textoOpciones(item.variacion, item.extras)
          return (
            <li key={indice} className="flex gap-3">
              <span className="w-6 shrink-0 text-muted">{item.cantidad}x</span>
              <span className="min-w-0 flex-1">
                {item.producto}
                {item.componentes?.map((componente, i) => <span key={i} className="block text-xs break-words text-muted">• {componente}</span>)}
                {opciones && <span className="block text-xs break-words text-muted">{opciones}</span>}
                {item.aclaracion && (
                  <span className="mt-1 block w-fit max-w-full rounded-xl bg-warning-surface px-2.5 py-1 text-xs font-semibold break-words">
                    {item.aclaracion}
                  </span>
                )}
              </span>
            </li>
          )
        })}
        {itemsOcultos > 0 && (
          <li className="pl-9 text-xs text-muted">
            + {itemsOcultos} {itemsOcultos === 1 ? 'producto más' : 'productos más'}
            {pedido.items.slice(4).some((item) => item.aclaracion) && ' (con aclaración)'}
          </li>
        )}
      </ul>

      {pedido.aclaracion && (
        <p className="rounded-2xl bg-warning-surface px-3 py-2 text-sm break-words">
          <span className="block text-xs text-muted max-sm:sr-only">Aclaración del pedido</span>
          {pedido.aclaracion}
        </p>
      )}

      {/* Celular, dirección e indicaciones: solo para el personal (esta pantalla). */}
      {!editandoEntrega && <DatosEntrega pedido={pedido} telefonoAparte={whatsappComoBoton} />}

      <div className="mt-auto flex flex-col gap-4 border-t border-border pt-4">
        {/* El total arriba a la derecha, grande; el pago va debajo, sin competir por el ancho. */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted">
              Total
              {pedido.estadoPago === 'pendiente' && pedido.estado !== 'cancelado' && <span className="text-danger"> · falta cobrar</span>}
            </span>
            <span className="text-2xl font-bold tabular-nums">{formatoPrecio.format(pedido.total)}</span>
          </div>
          {/* Falta cobrar ya se dice arriba y "esperando comprobante" lo dice el estado. */}
          {pedido.estado !== 'pendiente_pago' && pedido.estadoPago !== 'pendiente' && (
            <span className="self-start">
              <EtiquetaPago estado={pedido.estadoPago} metodo={pedido.metodoPago} />
            </span>
          )}
        </div>

        {soloLectura ? null : accion?.preparacion ? (
          <BotonPreparacion enPreparacion={accion.preparacion === 'listo'} disabled={ocupado || editandoEntrega} onClick={() => onAccion(accion)} />
        ) : accion ? (
          <button
            type="button"
            onClick={() => onAccion(accion)}
            disabled={ocupado || editandoEntrega}
            className={'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand py-3 text-base font-semibold text-on-brand hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 ' + claseRelieve}
          >
            <accion.icono className="size-4" />
            {accion.texto}
          </button>
        ) : pedido.estado === 'entregado' ? (
          <p className="inline-flex items-center justify-center gap-2 rounded-full bg-bg py-3 text-sm text-muted">
            <CircleCheck className="size-4" />
            {pedido.tipoEntrega === 'delivery' ? 'Entregado por delivery' : 'Entregado en mostrador'}
          </p>
        ) : pedido.estado === 'cancelado' ? (
          <p className="inline-flex items-center justify-center gap-2 rounded-full bg-bg py-3 text-sm text-danger">
            <X className="size-4" />
            Pedido cancelado
          </p>
        ) : null}

        {/* Si cobra, el botón y "falta cobrar" ya lo dicen: en celular no se repite. */}
        {!soloLectura && accion && pista && <p className={`-mt-2 text-center text-xs text-muted ${accion.pideCobro ? 'max-sm:hidden' : ''}`}>{pista}</p>}

        {soloLectura ? null : editandoEntrega ? (
          <FormularioDelivery
            pedido={pedido}
            guardando={ocupado}
            onGuardar={onGuardarDelivery}
            onCancelar={onCancelarEdicion}
          />
        ) : hayAccionesSecundarias && (
          <div className="flex flex-col gap-2">
            {whatsappComoBoton && (
              <a href={linkWhatsapp(pedido.telefono!)} target="_blank" rel="noreferrer" className={claseAccionSecundaria + ' sm:hidden'}>
                <MessageCircle className="size-4" />
                WhatsApp
              </a>
            )}
            {puedeModificar(pedido) && (
              <button type="button" onClick={onModificar} disabled={ocupado} className={claseAccionSecundaria}>
                <Pencil className="size-4" />
                Modificar pedido
              </button>
            )}
            {sePuedeCambiarEntrega && (
              <button type="button" onClick={onCambiarEntrega} disabled={ocupado} className={claseAccionSecundaria}>
                {pedido.tipoEntrega === 'retiro' ? <Bike className="size-4" /> : <ShoppingBag className="size-4" />}
                {pedido.tipoEntrega === 'retiro' ? 'Pasar a delivery' : 'Pasar a retiro'}
              </button>
            )}
            {puedeCancelar(pedido) && (
              <button type="button" onClick={onCancelarPedido} disabled={ocupado} className={claseAccionSecundaria + ' border-danger/40 text-danger hover:bg-danger/10'}>
                <X className="size-4" />
                Cancelar pedido
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

const sinSuscripcion = () => () => {}

type UltimaAccion = { texto: string; deshacer: () => Promise<ResultadoAccion> }

export function GestionPedidos({ soloLectura, sinCocina = false }: { soloLectura: boolean; sinCocina?: boolean }) {
  const { sucursal } = useSucursalActiva()
  const pedidosPantalla = usePedidosPantalla(sucursal?.idSucursal ?? null)
  const {
    pedidos, cargando, error, recargar, errorAccion, limpiarErrorAccion,
    cambiarTipoEntrega, deshacer: deshacerEstado,
  } = pedidosPantalla
  // Las horas dependen de la zona horaria del navegador: se muestran solo en el cliente.
  const enCliente = useSyncExternalStore(sinSuscripcion, () => true, () => false)

  const [filtro, setFiltro] = useState<Filtro>(sinCocina ? 'en_cocina' : 'por_entregar')
  const [filtroEntrega, setFiltroEntrega] = useState<FiltroEntrega>('todas')
  const [busqueda, setBusqueda] = useState('')
  const [ultimaAccion, setUltimaAccion] = useState<UltimaAccion | null>(null)
  // Pedidos con una acción esperando respuesta (se deshabilitan sus botones).
  const [ocupados, setOcupados] = useState<ReadonlySet<number>>(new Set())
  // Pedido que muestra el formulario de "Cambiar a delivery".
  const [editandoEntrega, setEditandoEntrega] = useState<number | null>(null)
  // Acción que espera el PIN de quien la hace: cobrar al entregar o cancelar.
  const [pidiendoPin, setPidiendoPin] = useState<{ pedido: PedidoPantalla; tipo: 'cobro' | 'cancelar' | 'aceptar' } | null>(null)
  const { caja, turno } = useTurnoCaja()
  const sinPin = useCobroSinPin()
  // Pedido que se está modificando.
  const [modificando, setModificando] = useState<PedidoPantalla | null>(null)

  // El aviso con "Deshacer" se oculta solo a los pocos segundos.
  useEffect(() => {
    if (!ultimaAccion) return
    const temporizador = setTimeout(() => setUltimaAccion(null), 6000)
    return () => clearTimeout(temporizador)
  }, [ultimaAccion])

  if (!enCliente || (cargando && !error)) {
    return <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando pedidos...</p>
  }

  const texto = busqueda.trim().toLowerCase().replace('#', '')
  const coincideBusqueda = (p: PedidoPantalla) =>
    texto === '' || p.cliente.toLowerCase().includes(texto) || String(p.idPedido).includes(texto)
  const coincideEntrega = (p: PedidoPantalla) => filtroEntrega === 'todas' || p.tipoEntrega === filtroEntrega

  const base = pedidos.filter((p) => coincideBusqueda(p) && coincideEntrega(p))
  const filtroActivo = filtros.find((f) => f.valor === filtro) ?? filtros[0]
  // Al buscar se miran todas las pestañas: quien busca un número no sabe en qué etapa está.
  const visibles = (texto ? [...base] : base.filter(filtroActivo.incluye)).sort((a, b) => b.idPedido - a.idPedido)

  // Corre una acción del pedido marcándolo como ocupado; si el servidor la acepta, ofrece
  // "Deshacer". Si falla, el aviso lo muestra EstadoConexion (errorAccion).
  async function correr(idPedido: number, accion: () => Promise<ResultadoAccion>, aviso?: UltimaAccion) {
    setOcupados((actuales) => new Set(actuales).add(idPedido))
    setUltimaAccion(null)
    const resultado = await accion()
    setOcupados((actuales) => {
      const siguientes = new Set(actuales)
      siguientes.delete(idPedido)
      return siguientes
    })
    if (resultado.ok && aviso) setUltimaAccion(aviso)
    return resultado
  }

  function ejecutar(pedido: PedidoPantalla, accion: AccionPrincipal) {
    if (accion.pideCobro) {
      setPidiendoPin({ pedido, tipo: 'cobro' })
      return
    }
    if (accion.pideAceptar && !sinPin) {
      setPidiendoPin({ pedido, tipo: 'aceptar' })
      return
    }
    void correr(pedido.idPedido, accion.ejecutar, {
      texto: accion.confirmacion,
      deshacer: () => deshacerEstado(pedido.idPedido, pedido.estado),
    })
  }

  // A retiro se cambia directo (con "Deshacer", que vuelve a cargar los datos de entrega
  // que tenía). A delivery primero se piden los datos en la tarjeta.
  function cambiarEntrega(pedido: PedidoPantalla) {
    if (pedido.tipoEntrega === 'retiro') {
      setEditandoEntrega(pedido.idPedido)
      return
    }
    const anterior: DatosDelivery = {
      telefono: pedido.telefono ?? '',
      direccion: pedido.direccion ?? '',
      idLocalidad: pedido.idLocalidad,
      recargoDeliveryAceptado: pedido.recargoDelivery,
      referencias: pedido.referencias ?? '',
    }
    void correr(pedido.idPedido, () => cambiarTipoEntrega(pedido.idPedido, 'retiro'), {
      texto: `Pedido #${pedido.idPedido} cambiado a retiro en mostrador.`,
      deshacer: () => cambiarTipoEntrega(pedido.idPedido, 'delivery', anterior),
    })
  }

  async function guardarDelivery(pedido: PedidoPantalla, datos: DatosDelivery) {
    const resultado = await correr(pedido.idPedido, () => cambiarTipoEntrega(pedido.idPedido, 'delivery', datos), {
      texto: `Pedido #${pedido.idPedido} cambiado a delivery.`,
      deshacer: () => cambiarTipoEntrega(pedido.idPedido, 'retiro'),
    })
    // Si falla, el formulario queda abierto con lo cargado para corregir.
    if (resultado.ok) setEditandoEntrega(null)
  }

  function deshacer() {
    if (!ultimaAccion) return
    const { deshacer: volver } = ultimaAccion
    setUltimaAccion(null)
    void volver()
  }

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoGestion
        titulo="Pedidos"
        descripcionSoloPc
        descripcion={soloLectura ? 'Seguimiento de los pedidos de la sucursal.' : 'Entregá, cobrá y seguí cada pedido de la sucursal.'}
        buscador={<Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Cliente o número" etiqueta="Buscar pedido por cliente o número" />}
        filtros={
          <div className="segmentado">
            {([
              { valor: 'todas', texto: 'Todas' },
              { valor: 'retiro', texto: 'Retiro' },
              { valor: 'delivery', texto: 'Delivery' },
            ] as const).map(({ valor, texto: etiqueta }) => (
              <button key={valor} type="button" onClick={() => setFiltroEntrega(valor)} aria-pressed={filtroEntrega === valor} className="segmentado-item">
                {etiqueta}
              </button>
            ))}
          </div>
        }
      >
        {/* En celular, dos por fila: las cuatro a la vista, sin deslizar. */}
        <div className="fila-filtros max-sm:mx-0 max-sm:grid max-sm:grid-cols-2 max-sm:overflow-visible max-sm:p-0 max-sm:[&>.filtro-item]:justify-center">
          {filtros.map((f) => {
            const cantidad = base.filter(f.incluye).length
            // Solo llevan contador las que piden algo acá; con Cocina, preparar no es tarea de esta pantalla.
            const conContador = f.valor === 'por_confirmar' || f.valor === 'por_entregar' || (sinCocina && f.valor === 'en_cocina')
            return (
              <button key={f.valor} type="button" onClick={() => setFiltro(f.valor)} aria-pressed={filtro === f.valor} className="filtro-item">
                {f.texto}
                {conContador && cantidad > 0 && (
                  <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-xs text-on-brand">{cantidad}</span>
                )}
              </button>
            )
          })}
        </div>
      </EncabezadoGestion>

      <EstadoConexion
        error={error}
        errorAccion={errorAccion}
        onReintentar={() => void recargar()}
        onCerrarAviso={limpiarErrorAccion}
      />

      {texto && <p className="-mb-3 text-sm text-muted">Resultados en todas las pestañas.</p>}

      {visibles.length === 0 ? (
        <p className="rounded-3xl bg-surface p-10 text-center text-muted">{texto ? 'No se encontró ningún pedido.' : 'No hay pedidos en esta sección.'}</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
          {visibles.map((pedido) => (
            <TarjetaPedido
              key={pedido.idPedido}
              pedido={pedido}
              acciones={pedidosPantalla}
              ocupado={ocupados.has(pedido.idPedido)}
              editandoEntrega={editandoEntrega === pedido.idPedido && pedido.tipoEntrega === 'retiro'}
              onAccion={(accion) => ejecutar(pedido, accion)}
              onCambiarEntrega={() => cambiarEntrega(pedido)}
              onCancelarPedido={() => setPidiendoPin({ pedido, tipo: 'cancelar' })}
              onModificar={() => setModificando(pedido)}
              onGuardarDelivery={(datos) => void guardarDelivery(pedido, datos)}
              onCancelarEdicion={() => setEditandoEntrega(null)}
              soloLectura={soloLectura}
            />
          ))}
        </div>
      )}

      {modificando && (
        <ModificarPedido
          pedido={modificando}
          onCerrar={() => setModificando(null)}
          onConfirmar={async (cantidades, items, pin) => {
            const resultado = await correr(modificando.idPedido, () => pedidosPantalla.modificarPedido(modificando.idPedido, cantidades, items, pin))
            return resultado.ok ? null : resultado.error
          }}
        />
      )}

      {pidiendoPin && (
        <ModalPin
          titulo={pidiendoPin.tipo === 'cobro' ? `Cobrar pedido #${pidiendoPin.pedido.idPedido}`
            : pidiendoPin.tipo === 'aceptar' ? `Aceptar pedido #${pidiendoPin.pedido.idPedido}`
            : `Cancelar pedido #${pidiendoPin.pedido.idPedido}`}
          descripcion={pidiendoPin.tipo === 'cobro' ? `Recibís ${formatoPrecio.format(pidiendoPin.pedido.total)} en efectivo.`
            : pidiendoPin.tipo === 'aceptar' ? `Confirmá que recibiste la transferencia de ${formatoPrecio.format(pidiendoPin.pedido.total)}.`
            : undefined}
          textoBoton={pidiendoPin.tipo === 'cobro' ? 'Entregado y cobrado' : pidiendoPin.tipo === 'aceptar' ? 'Aceptar pedido' : 'Cancelar pedido'}
          pedirMotivo={pidiendoPin.tipo === 'cancelar'}
          aviso={pidiendoPin.tipo === 'cobro' && !turno ? 'La caja está cerrada. Abrila desde Caja para registrar el cobro.' : undefined}
          onCerrar={() => setPidiendoPin(null)}
          onConfirmar={async (pin, motivo) => {
            const { pedido, tipo } = pidiendoPin
            const resultado = tipo === 'aceptar'
              ? await correr(pedido.idPedido, () => pedidosPantalla.confirmarPago(pedido.idPedido, pin), {
                  texto: `Pedido #${pedido.idPedido} aceptado. Pasa a Cocina.`,
                  deshacer: () => deshacerEstado(pedido.idPedido, pedido.estado),
                })
              : tipo === 'cobro'
              ? await correr(pedido.idPedido, () => pedidosPantalla.marcarEntregado(pedido.idPedido, { pin, idCaja: caja!.idCaja }), {
                  texto: `Pedido #${pedido.idPedido} entregado y cobrado.`,
                  deshacer: () => deshacerEstado(pedido.idPedido, pedido.estado),
                })
              : await correr(pedido.idPedido, () => pedidosPantalla.cancelarPedido(pedido.idPedido, motivo, pin))
            return resultado.ok ? null : resultado.error
          }}
        />
      )}

      {ultimaAccion && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-center gap-3 rounded-full bg-text py-2 pr-2 pl-5 text-sm text-surface shadow-xl"
        >
          <CircleCheck className="size-4 shrink-0 text-success" />
          <span className="min-w-0 flex-1 truncate">{ultimaAccion.texto}</span>
          <button
            type="button"
            onClick={deshacer}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-accent transition-colors hover:bg-surface/10"
          >
            <RotateCcw className="size-3.5" />
            Deshacer
          </button>
        </div>
      )}
    </div>
  )
}
