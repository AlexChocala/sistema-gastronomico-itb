'use client'

// Cambiar un pedido online que todavía no empezó a prepararse (lo pide el cliente por
// WhatsApp): subir o bajar cantidades, quitar y sumar productos, en la misma ventana. Lo que
// ya estaba mantiene su precio; lo nuevo se elige como en Caja. El servidor recalcula el total
// y, si el pedido ya salió de ese estado, lo rechaza y se avisa.

import { useEffect, useMemo, useRef, useState } from 'react'
import { AclaracionLinea } from '@/components/pedidos/AclaracionLinea'
import { itemsParaPedido } from '@/lib/pedidos/items-pedido'
import { SelectorCombo, recargoElegido } from '@/components/combos/SelectorCombo'
import {
  eleccionesIniciales, esParteFija, partePendiente, textosCombo, type EleccionCombo, type GrupoCombo,
} from '@/lib/combos/combos-reglas'
import { Minus, Plus, Search, Trash2 } from '@/components/icons'
import { Modal } from '@/components/ui/Modal'
import { claseBotonAcento, claseBotonPie, claseBotonSecundario, claseCampo, clasePieVentana } from '@/components/ui/estilos-formulario'
import { CampoPinCaja } from '@/components/caja/CamposCaja'
import { MAX_CANTIDAD_ITEM, MAX_EXTRAS_ITEM, MAX_ITEMS_PEDIDO, claveCombinacion } from '@/lib/pedidos/pedidos-validacion'
import type { ItemAgregado, PedidoPantalla } from '@/lib/pedidos/pedidos-pantallas'
import { formatearPrecio } from '@/lib/utils/precio'
import { useCobroSinPin } from '@/lib/negocio/useCobroSinPin'

type Opcion = { nombre: string; precioAdicional: number }
type Variacion = Opcion & { idVariacion: number }
type Extra = Opcion & { idExtra: number }
type Producto = {
  idProducto: number; nombre: string; categoria: string; precio: number
  variaciones: Variacion[]; extras: Extra[]; disponible: boolean; permiteAclaraciones: boolean
  combo?: GrupoCombo[]
}
// `id` fijo: la aclaración se escribe sin que la fila se vuelva a crear.
type Linea = {
  id: number; producto: Producto; variacion: Variacion | null; extras: Extra[]; combo: EleccionCombo[]; aclaracion: string; cantidad: number
}

const claveDe = (producto: Producto, variacion: Variacion | null, extras: Extra[], combo: EleccionCombo[], aclaracion = '') =>
  claveCombinacion(producto.idProducto, variacion?.idVariacion ?? null, extras.map((e) => e.idExtra), aclaracion, combo)
const precioDe = (l: Pick<Linea, 'producto' | 'variacion' | 'extras' | 'combo'>) =>
  l.producto.precio + (l.variacion?.precioAdicional ?? 0) + l.extras.reduce((suma, e) => suma + e.precioAdicional, 0)
    + recargoElegido(l.producto.combo ?? [], l.combo)

// Los botones − y + de cada línea, con tamaño para el dedo.
const claseContador = 'flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-bg disabled:cursor-not-allowed disabled:opacity-40 sm:size-9'

function Cantidad({ producto, valor, minimo, onCambiar }: { producto: string; valor: number; minimo: number; onCambiar: (delta: number) => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface">
      <button type="button" onClick={() => onCambiar(-1)} disabled={valor <= minimo} aria-label={`Restar una de ${producto}`} className={claseContador}>
        <Minus className="size-4" />
      </button>
      <span className="w-6 text-center tabular-nums">{valor}</span>
      <button type="button" onClick={() => onCambiar(1)} disabled={valor >= MAX_CANTIDAD_ITEM} aria-label={`Sumar una de ${producto}`} className={claseContador}>
        <Plus className="size-4" />
      </button>
    </span>
  )
}

function BotonQuitar({ producto, onClick }: { producto: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Quitar ${producto}`} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm text-danger hover:bg-danger/10 sm:min-h-9">
      <Trash2 className="size-4" />
      Quitar
    </button>
  )
}

export function ModificarPedido({
  pedido, onConfirmar, onCerrar,
}: {
  pedido: PedidoPantalla
  onConfirmar: (cantidades: { idDetalle: number; cantidad: number }[], items: ItemAgregado[], pin: string) => Promise<string | null>
  onCerrar: () => void
}) {
  const [productos, setProductos] = useState<Producto[]>([])
  const [cargando, setCargando] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([])
  // Cantidad nueva de las líneas que ya estaban (0 = se quita). Sin entrada: queda igual.
  const [cambiadas, setCambiadas] = useState<Record<number, number>>({})
  const [agregando, setAgregando] = useState(false)
  // Producto con opciones que se está eligiendo.
  const [eligiendo, setEligiendo] = useState<Producto | null>(null)
  const [idVariacion, setIdVariacion] = useState<number | null>(null)
  const [idExtras, setIdExtras] = useState<number[]>([])
  const [elecciones, setElecciones] = useState<EleccionCombo[]>([])
  const [faltaEn, setFaltaEn] = useState<number | null>(null)
  const [pin, setPin] = useState('')
  const sinPin = useCobroSinPin()
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)
  const siguienteId = useRef(1)

  useEffect(() => {
    let activo = true
    fetch('/api/productos/caja', { cache: 'no-store' })
      .then(async (respuesta) => {
        const datos = await respuesta.json()
        if (!respuesta.ok) throw new Error(datos?.error ?? 'No se pudieron cargar los productos.')
        if (activo) setProductos(datos.productos ?? [])
      })
      .catch((e) => activo && setError(e instanceof Error ? e.message : 'No se pudieron cargar los productos.'))
      .finally(() => activo && setCargando(false))
    return () => { activo = false }
  }, [])

  const visibles = useMemo(
    () => productos.filter((p) => p.disponible && p.nombre.toLowerCase().includes(busqueda.trim().toLowerCase())),
    [productos, busqueda],
  )
  const cantidadDe = (item: PedidoPantalla['items'][number]) => cambiadas[item.idDetalle] ?? item.cantidad
  const cantidades = pedido.items
    .filter((item) => cantidadDe(item) !== item.cantidad)
    .map((item) => ({ idDetalle: item.idDetalle, cantidad: cantidadDe(item) }))
  const total = pedido.total
    + pedido.items.reduce((suma, item) => suma + (cantidadDe(item) - item.cantidad) * item.precioUnitario, 0)
    + lineas.reduce((suma, l) => suma + precioDe(l) * l.cantidad, 0)
  const quedan = pedido.items.filter((item) => cantidadDe(item) > 0).length + lineas.length
  const hayCambios = cantidades.length > 0 || lineas.length > 0

  function sumar(producto: Producto, variacion: Variacion | null, extras: Extra[], combo: EleccionCombo[]) {
    const clave = claveDe(producto, variacion, extras, combo)
    const id = siguienteId.current++
    setError('')
    setAgregando(false)
    setBusqueda('')
    setLineas((actuales) => {
      // Solo se junta con una línea igual y sin aclaración.
      const igual = actuales.find((l) => claveDe(l.producto, l.variacion, l.extras, l.combo, l.aclaracion) === clave)
      return igual
        ? actuales.map((l) => (l.id === igual.id ? { ...l, cantidad: Math.min(MAX_CANTIDAD_ITEM, l.cantidad + 1) } : l))
        : [...actuales, { id, producto, variacion, extras, combo, aclaracion: '', cantidad: 1 }]
    })
  }

  function elegir(producto: Producto) {
    const grupos = producto.combo ?? []
    if (producto.variaciones.length === 0 && producto.extras.length === 0 && grupos.every(esParteFija)) {
      return sumar(producto, null, [], eleccionesIniciales(grupos))
    }
    setElecciones(eleccionesIniciales(grupos))
    setFaltaEn(null)
    setEligiendo(producto)
    setIdVariacion(producto.variaciones[0]?.idVariacion ?? null)
    setIdExtras([])
  }

  function confirmarEleccion() {
    if (!eligiendo) return
    const variacion = eligiendo.variaciones.find((v) => v.idVariacion === idVariacion) ?? null
    const grupos = eligiendo.combo ?? []
    const falta = partePendiente(grupos, elecciones)
    if (falta) {
      setFaltaEn(falta.grupo.idGrupo)
      return
    }
    sumar(eligiendo, variacion, eligiendo.extras.filter((e) => idExtras.includes(e.idExtra)), grupos.length > 0 ? elecciones : [])
    setEligiendo(null)
  }

  function cambiarCantidad(id: number, delta: number) {
    setLineas((actuales) => actuales
      .map((l) => (l.id === id ? { ...l, cantidad: Math.min(MAX_CANTIDAD_ITEM, l.cantidad + delta) } : l))
      .filter((l) => l.cantidad > 0))
  }

  function cambiarAclaracion(id: number, aclaracion: string) {
    setLineas((actuales) => actuales.map((l) => (l.id === id ? { ...l, aclaracion } : l)))
  }

  async function confirmar() {
    if (!hayCambios) return
    if (quedan === 0) return setError('El pedido no puede quedar vacío. Para anularlo usá "Cancelar pedido".')
    if (quedan > MAX_ITEMS_PEDIDO) return setError('El pedido tiene demasiados productos.')
    if (!sinPin && !/^\d{4}$/.test(pin)) return setError('El PIN tiene que tener 4 números.')
    setEnviando(true)
    setError('')
    const resultado = await onConfirmar(
      cantidades,
      itemsParaPedido(lineas.map((l) => ({
        idProducto: l.producto.idProducto, cantidad: l.cantidad,
        ...(l.variacion ? { idVariacion: l.variacion.idVariacion } : {}),
        ...(l.extras.length > 0 ? { extras: l.extras.map((e) => e.idExtra) } : {}),
        ...(l.combo.length > 0 ? { combo: l.combo } : {}),
        ...(l.aclaracion.trim() ? { aclaracion: l.aclaracion.trim() } : {}),
      }))),
      pin,
    )
    setEnviando(false)
    if (resultado === null) return onCerrar()
    setError(resultado)
    setPin('')
  }

  const vista = eligiendo ? 'opciones' : agregando ? 'buscar' : 'pedido'
  const volver = () => (eligiendo ? setEligiendo(null) : setAgregando(false))

  return (
    <Modal
      titulo={vista === 'pedido' ? `Modificar pedido #${pedido.idPedido}` : vista === 'buscar' ? 'Agregar producto' : eligiendo!.nombre}
      subtitulo={pedido.cliente}
      onCerrar={onCerrar}
      onVolver={vista === 'pedido' ? undefined : volver}
      // Las ventanas que se abren adentro (PIN) no deben guardar el pedido al enviarse.
      onGuardar={(evento) => {
        if (evento.target !== evento.currentTarget) return
        evento.preventDefault()
        if (vista === 'pedido') void confirmar()
      }}
      textoGuardar="Guardar cambios"
      ocupado={enviando}
      guardarDeshabilitado={!hayCambios}
      error={error}
      pie={vista === 'pedido' ? undefined : (
        <div className={clasePieVentana}>
          <button type="button" onClick={volver} className={`${claseBotonSecundario} ${claseBotonPie}`}>Volver</button>
          {vista === 'opciones' && <button type="button" onClick={confirmarEleccion} className={`${claseBotonAcento} ${claseBotonPie}`}>Sumar</button>}
        </div>
      )}
    >
      {eligiendo ? (
        <div className="flex flex-col gap-4">
            {eligiendo.variaciones.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="sr-only">Variación</legend>
                {eligiendo.variaciones.map((v) => (
                  <label key={v.idVariacion} className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2">
                      <input type="radio" name="variacion" checked={idVariacion === v.idVariacion} onChange={() => setIdVariacion(v.idVariacion)} />
                      {v.nombre}
                    </span>
                    <span className="text-muted">{formatearPrecio(eligiendo.precio + v.precioAdicional)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <SelectorCombo
              grupos={eligiendo.combo ?? []}
              elecciones={elecciones}
              onCambiar={setElecciones}
              nombreCampos="agregar-combo"
              pendiente={partePendiente(eligiendo.combo ?? [], elecciones)?.grupo.idGrupo === faltaEn ? faltaEn : null}
            />
            {eligiendo.extras.length > 0 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm text-muted">Extras</legend>
                {eligiendo.extras.map((e) => {
                  const marcado = idExtras.includes(e.idExtra)
                  return (
                    <label key={e.idExtra} className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox" checked={marcado}
                          disabled={!marcado && idExtras.length >= MAX_EXTRAS_ITEM}
                          onChange={() => setIdExtras((actuales) => (marcado ? actuales.filter((id) => id !== e.idExtra) : [...actuales, e.idExtra]))}
                        />
                        {e.nombre}
                      </span>
                      <span className="text-muted">+ {formatearPrecio(e.precioAdicional)}</span>
                    </label>
                  )
                })}
              </fieldset>
            )}
        </div>
      ) : agregando ? (
        <>
          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
            <input type="search" maxLength={100} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} placeholder="Buscar producto" aria-label="Buscar producto" className={`${claseCampo} pl-11`} />
          </label>
          <ul className="flex flex-col gap-1">
            {cargando && <li className="p-3 text-center text-sm text-muted">Cargando…</li>}
            {visibles.map((p) => (
              <li key={p.idProducto}>
                <button type="button" onClick={() => elegir(p)} className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm hover:bg-bg">
                  <span className="min-w-0 break-words">{p.nombre}</span>
                  <span className="flex shrink-0 items-center gap-2 text-muted">
                    {formatearPrecio(p.precio)}
                    <Plus className="size-4" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {pedido.items.map((item) => {
              const cantidad = cantidadDe(item)
              const detalle = [item.variacion, ...(item.componentes ?? []), ...item.extras.map((e) => `+ ${e}`)].filter(Boolean).join(' · ')
              const cambiar = (valor: number) => { setError(''); setCambiadas((previas) => ({ ...previas, [item.idDetalle]: valor })) }
              return (
                <li key={item.idDetalle} className="flex flex-col gap-2 rounded-2xl bg-bg p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <span className={`min-w-0 ${cantidad === 0 ? 'text-muted line-through' : ''}`}>
                      {item.producto}
                      {detalle && <span className="block text-xs text-muted">{detalle}</span>}
                      {item.aclaracion && <span className="block text-xs text-muted">{item.aclaracion}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatearPrecio(item.precioUnitario * cantidad)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    {cantidad === 0 ? (
                      <>
                        <span className="text-danger">Se quita</span>
                        <button type="button" onClick={() => cambiar(item.cantidad)} className="min-h-11 cursor-pointer rounded-full px-3 text-accent hover:underline sm:min-h-9">Deshacer</button>
                      </>
                    ) : (
                      <>
                        <Cantidad producto={item.producto} valor={cantidad} minimo={1} onCambiar={(delta) => cambiar(cantidad + delta)} />
                        <BotonQuitar producto={item.producto} onClick={() => cambiar(0)} />
                      </>
                    )}
                  </div>
                </li>
              )
            })}
            {lineas.map((l) => (
              <li key={`nueva-${l.id}`} className="flex flex-col gap-2 rounded-2xl border border-accent/40 p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    {l.producto.nombre}
                    <span className="block text-xs text-muted">
                      {['Nuevo', l.variacion?.nombre, ...textosCombo(l.producto.combo ?? [], l.combo), ...l.extras.map((e) => `+ ${e.nombre}`)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatearPrecio(precioDe(l) * l.cantidad)}</span>
                </div>
                {l.producto.permiteAclaraciones && (
                  <AclaracionLinea producto={l.producto.nombre} categoria={l.producto.categoria} valor={l.aclaracion} onCambiar={(texto) => cambiarAclaracion(l.id, texto)} />
                )}
                <div className="flex items-center justify-between gap-3">
                  <Cantidad producto={l.producto.nombre} valor={l.cantidad} minimo={1} onCambiar={(delta) => cambiarCantidad(l.id, delta)} />
                  <BotonQuitar producto={l.producto.nombre} onClick={() => cambiarCantidad(l.id, -l.cantidad)} />
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => { setError(''); setAgregando(true) }} className={`${claseBotonSecundario} shrink-0`}>
            <Plus className="size-4" />
            Agregar producto
          </button>
          <div className="flex items-end justify-between gap-3 border-t border-border pt-4">
            <span className="text-sm text-muted">
              {total !== pedido.total ? 'Total nuevo' : 'Total'}
              {total !== pedido.total && <span className="block text-xs">Antes {formatearPrecio(pedido.total)}</span>}
            </span>
            <span className="text-2xl font-bold tabular-nums">{formatearPrecio(total)}</span>
          </div>
          {!sinPin && <CampoPinCaja id="modificar-pin" valor={pin} onCambiar={setPin} />}
        </>
      )}
    </Modal>
  )
}
