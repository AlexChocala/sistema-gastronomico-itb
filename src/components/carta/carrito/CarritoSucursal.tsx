'use client'

// Carrito de una sucursal: una fila por combinación (producto + tamaño + extras) con su
// cantidad y subtotal, y el total. El tacho saca la línea al instante y muestra
// "Deshacer" unos segundos (en lugar de pedir confirmación). Recibe del servidor los
// productos vigentes del menú para sacar los que ya no se ofrecen (y avisarlo) y
// actualizar precios.

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Pencil, ShoppingCart, Trash2 } from '@/components/icons'
import { ModalProducto } from '@/components/carta/menu/ModalProducto'
import type { ProductoMenu } from '@/lib/sucursales/sucursales-publicas'
import { estilosBoton } from '@/components/ui/Button'
import { nombreLinea, useCarrito, useHidratado, type EleccionProducto, type ItemCarrito, type ProductoCarrito } from '@/lib/pedidos/carrito'
import { MAX_ACLARACION, MAX_CANTIDAD_ITEM } from '@/lib/pedidos/pedidos-validacion'
import { formatearPrecio } from '@/lib/utils/precio'
import { AvisoDeshacer } from '@/components/carta/compartidos/AvisoDeshacer'
import { AvisoQuitados } from '@/components/carta/compartidos/AvisoQuitados'
import { FotoProducto } from '@/components/carta/compartidos/FotoProducto'
import { textoProductos } from '@/components/carta/compartidos/BarraCarrito'
import { SelectorCantidad } from '@/components/carta/compartidos/SelectorCantidad'
import type { Sugerencia } from '@/lib/pedidos/sugerencias-carrito'
import { SugerenciasCarrito } from './SugerenciasCarrito'

const claseAccion =
  'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-2 text-sm text-muted transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-accent'

// Sin opciones, extras ni aclaración no hay nada que cambiar (la cantidad ya está a mano).
function sePuedeEditar(producto: ProductoMenu | undefined) {
  return producto !== undefined && (producto.variaciones.length > 1 || producto.extras.length > 0 || producto.permiteAclaraciones
    || (producto.combo ?? []).some((grupo) => grupo.opciones.length > 1))
}

// La última línea quitada, para "Deshacer". `id` cambia con cada quitado para reiniciar
// el aviso (y su tiempo).
type Quitada = { id: number; linea: ItemCarrito; indice: number }

// Opción y extras de una línea, uno por renglón. Con extras se muestra también cuánto sale
// el producto sin ellos, para que se entienda de dónde sale el total. Ocupa todo el ancho:
// los precios quedan en la misma columna que el subtotal.
function OpcionesLinea({ variacion, extras, componentes = [], precioUnitario }: Pick<ItemCarrito, 'variacion' | 'extras' | 'componentes' | 'precioUnitario'>) {
  if (!variacion && extras.length === 0 && componentes.length === 0) return null
  // Lo que suman las partes del combo con costo.
  const recargos = componentes.reduce((suma, componente) => suma + componente.recargo, 0)
  // Incluye la opción elegida. Null en carritos guardados sin el precio de cada extra.
  const sinExtras = (extras.length > 0 || recargos > 0) && extras.every((extra) => extra.precioAdicional !== undefined)
    ? precioUnitario - recargos - extras.reduce((suma, extra) => suma + (extra.precioAdicional ?? 0), 0)
    : null
  return (
    <ul className="flex flex-col gap-0.5 text-sm font-normal text-muted">
      {(variacion || sinExtras !== null) && (
        <li className="flex justify-between gap-3">
          <span className="min-w-0 break-words">{variacion ?? 'Precio base'}</span>
          {sinExtras !== null && <span className="shrink-0 tabular-nums">{formatearPrecio(sinExtras)}</span>}
        </li>
      )}
      {componentes.map((componente, indice) => (
        <li key={indice} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">{componente.texto}</span>
          <span className="shrink-0 tabular-nums">{componente.recargo > 0 ? `+ ${formatearPrecio(componente.recargo)}` : 'Incluido'}</span>
        </li>
      ))}
      {extras.map((extra) => (
        <li key={extra.idExtra} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">{extra.nombre}</span>
          {extra.precioAdicional !== undefined && (
            <span className="shrink-0 tabular-nums">+ {formatearPrecio(extra.precioAdicional)}</span>
          )}
        </li>
      ))}
    </ul>
  )
}

export function CarritoSucursal({ slug, productos, sugerencias = [], catalogo = {} }: {
  slug: string
  productos: ProductoCarrito[]
  // Productos del menú vigente, por id.
  catalogo?: Record<number, { producto: ProductoMenu; categoria: string }>
  // Bebidas y postres disponibles; vacío si el local no toma pedidos ahora.
  sugerencias?: Sugerencia[]
}) {
  const carrito = useCarrito(slug)
  const { reconciliar } = carrito
  const hidratado = useHidratado()
  const [quitada, setQuitada] = useState<Quitada | null>(null)
  const [editando, setEditando] = useState<ItemCarrito | null>(null)
  const [avisoTope, setAvisoTope] = useState(false)
  const enEdicion = editando ? catalogo[editando.idProducto] : undefined

  // Al guardar, el foco vuelve al "Editar" de la línea (que puede haber cambiado de clave).
  function guardarCambios(anterior: ItemCarrito, producto: ProductoMenu, eleccion: EleccionProducto) {
    const { resultado, clave } = carrito.editar(anterior.clave, producto, eleccion)
    setAvisoTope(resultado === 'limitado' || resultado === 'tope-cantidad')
    const selector = `[data-editar="${CSS.escape(clave)}"]`
    requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus())
  }

  useEffect(() => {
    reconciliar(productos)
  }, [reconciliar, productos])

  function quitar(item: ItemCarrito) {
    const resultado = carrito.quitar(item.clave)
    if (resultado) setQuitada((previa) => ({ id: (previa?.id ?? 0) + 1, ...resultado }))
  }

  function deshacer() {
    if (!quitada) return
    carrito.restaurar(quitada.linea, quitada.indice)
    setQuitada(null)
    // El aviso desaparece: el foco vuelve al tacho de la línea restaurada.
    const clave = CSS.escape(quitada.linea.clave)
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-quitar="${clave}"]`)?.focus())
  }

  const cerrarAviso = useCallback(() => setQuitada(null), [])

  const aviso = <AvisoQuitados nombres={carrito.productosQuitados} onCerrar={carrito.descartarAviso} />
  const avisoDeshacer = quitada && (
    <AvisoDeshacer key={quitada.id} nombre={nombreLinea(quitada.linea)} onDeshacer={deshacer} onCerrar={cerrarAviso} />
  )

  // Antes de hidratar el carrito siempre parece vacío: se muestra un esqueleto.
  if (!hidratado) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">Cargando tu carrito…</span>
        {[0, 1].map((indice) => (
          <div key={indice} className="h-24 animate-pulse rounded-3xl bg-surface motion-reduce:animate-none" />
        ))}
      </div>
    )
  }

  if (carrito.items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {aviso}
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface px-6 py-10 text-center shadow-sm">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-accent">
            <ShoppingCart className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold">Tu carrito está vacío</h2>
          <p className="max-w-xs text-sm font-normal text-muted">Mirá el menú y sumá lo que tengas ganas de comer.</p>
          <Link href={`/${slug}`} className={`${estilosBoton({ variant: 'acento', tamano: 'grande' })} mt-2 max-w-xs`}>
            Ver el menú
          </Link>
        </div>
        {/* Si se acaba de quitar la última línea, "Deshacer" sigue a mano. */}
        {avisoDeshacer && (
          <div className="fixed inset-x-0 bottom-0 z-30">
            <div className="mx-auto max-w-2xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{avisoDeshacer}</div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 pb-36">
      {aviso}

      {/* Todo lo elegido va en una sola tarjeta, aparte de las sugerencias. Entre productos,
          una línea gruesa de borde a borde y más aire que dentro de cada uno. */}
      <ul className="rounded-3xl bg-surface shadow-sm" aria-label="Productos en tu carrito">
        {carrito.items.map((item) => (
          <li key={item.clave} className="flex flex-col gap-2 border-t-2 border-border px-4 py-6 first:border-t-0">
            {/* Mismo tamaño de foto que las sugerencias. El desglose va debajo a todo el ancho. */}
            <div className="flex items-center gap-3">
              <FotoProducto
                nombre={item.nombre}
                categoria={catalogo[item.idProducto]?.categoria ?? ''}
                imagenUrl={catalogo[item.idProducto]?.producto.imagenUrl}
                className="size-14 shrink-0"
              />
              <h2 className="min-w-0 leading-snug font-semibold break-words">{item.nombre}</h2>
            </div>

            <OpcionesLinea variacion={item.variacion} extras={item.extras} componentes={item.componentes} precioUnitario={item.precioUnitario} />
            {item.aclaracion && <p className="text-sm font-normal break-words">“{item.aclaracion}”</p>}

            {/* Cierra la cuenta del producto. Su línea es fina y no llega a los bordes, a
                diferencia de la que separa productos. */}
            <p className="flex items-baseline justify-between gap-3 border-t border-border/60 pt-2 tabular-nums">
              <span className="font-semibold">
                Subtotal
                {/* Con varias unidades: el desglose de arriba es el de una sola. */}
                {item.cantidad > 1 && (
                  <span className="ml-1.5 text-sm font-normal text-muted">({item.cantidad} × {formatearPrecio(item.precioUnitario)})</span>
                )}
              </span>
              <span className="shrink-0 text-lg font-semibold">{formatearPrecio(item.precioUnitario * item.cantidad)}</span>
            </p>

            {/* Quitar va en la otra punta del "+", para no borrar sin querer. */}
            {/* En pantallas muy angostas el contador baja a otro renglón en vez de salirse. */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Primero la acción que conserva el producto; separadas para no tocar la otra. */}
              <div className="-ml-2 flex items-center gap-2">
                {sePuedeEditar(catalogo[item.idProducto]?.producto) && (
                  <button
                    type="button"
                    onClick={() => setEditando(item)}
                    data-editar={item.clave}
                    aria-haspopup="dialog"
                    aria-label={`Editar ${nombreLinea(item)}`}
                    className={`${claseAccion} hover:text-text`}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                    Editar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => quitar(item)}
                  data-quitar={item.clave}
                  aria-label={`Quitar ${nombreLinea(item)} del carrito`}
                  className={`${claseAccion} hover:text-danger`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Quitar
                </button>
              </div>
              <div className="ml-auto">
                <SelectorCantidad
                  nombre={nombreLinea(item)}
                  cantidad={item.cantidad}
                  onSumar={() => carrito.cambiarCantidad(item.clave, item.cantidad + 1)}
                  onRestar={() => carrito.cambiarCantidad(item.clave, item.cantidad - 1)}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>

      {avisoTope && (
        <p role="status" className="rounded-2xl bg-surface px-4 py-3 text-sm shadow-sm">
          Podés pedir hasta {MAX_CANTIDAD_ITEM} unidades de cada combinación: dejamos {MAX_CANTIDAD_ITEM}.
        </p>
      )}

      {editando && enEdicion && (
        <ModalProducto
          key={editando.clave}
          producto={enEdicion.producto}
          categoria={enEdicion.categoria}
          inicial={{
            idVariacion: editando.idVariacion,
            extras: editando.extras.map((extra) => extra.idExtra),
            cantidad: editando.cantidad,
            aclaracion: editando.aclaracion,
            combo: editando.combo,
          }}
          onAgregar={(eleccion) => guardarCambios(editando, enEdicion.producto, eleccion)}
          onCerrar={() => setEditando(null)}
        />
      )}

      <SugerenciasCarrito
        candidatos={sugerencias}
        // Lo que viene dentro de un combo también cuenta: si ya trae bebida, no se sugiere otra.
        idsEnCarrito={carrito.items.flatMap((item) => [item.idProducto, ...(item.componentes ?? []).map((c) => c.idProducto)])}
        onAgregar={(sugerencia, eleccion) => void carrito.agregar(sugerencia.producto, eleccion)}
      />

      {/* Para lo que vale para todo el pedido; lo de cada producto se escribe al agregarlo. */}
      <div className="flex flex-col gap-2 rounded-3xl bg-surface p-4 shadow-sm">
        <label htmlFor="aclaracion-pedido" className="font-semibold">
          Aclaración para todo el pedido <span className="text-sm font-normal text-muted">(opcional)</span>
        </label>
        <textarea
          id="aclaracion-pedido"
          rows={2}
          maxLength={MAX_ACLARACION}
          value={carrito.aclaracion}
          onChange={(evento) => carrito.cambiarAclaracion(evento.target.value)}
          placeholder="Ej: mandar cubiertos"
          aria-describedby="aclaracion-pedido-largo"
          className="w-full resize-none rounded-2xl border border-border bg-bg px-4 py-3 text-sm font-normal outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        <p id="aclaracion-pedido-largo" className="self-end text-xs font-normal text-muted tabular-nums">
          {carrito.aclaracion.length}/{MAX_ACLARACION}
        </p>
      </div>

      <Link
        href={`/${slug}`}
        className="self-center rounded-full px-4 py-3 text-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
      >
        Seguir agregando productos
      </Link>

      {/* Total y "Finalizar pedido" siempre a mano, fijos abajo (con "Deshacer" encima si hace falta). */}
      {/* Un solo panel sólido: total y botón van juntos y no se transparenta la lista. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
        <div className="pointer-events-auto mx-auto flex max-w-2xl flex-col gap-3 px-4">
          {avisoDeshacer}
        </div>
        <div className="pointer-events-auto border-t border-border/60 bg-surface shadow-[0_-4px_16px_rgb(0_0_0/0.06)]">
          <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-muted">Total · {textoProductos(carrito.cantidadTotal)}</span>
              <span className="text-xl font-semibold tabular-nums">{formatearPrecio(carrito.total)}</span>
            </div>
            <Link href={`/${slug}/checkout`} className={estilosBoton({ variant: 'acento', tamano: 'grande' })}>
              Finalizar pedido
              <ArrowRight className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
