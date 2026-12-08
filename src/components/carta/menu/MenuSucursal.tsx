'use client'

// Carta de una sucursal con su carrito: categorías, productos (tocar la tarjeta o
// "Agregar" abre el modal del producto para elegir opciones y cantidad) y la barra fija
// para ir al carrito. Los datos llegan del servidor (app/[sucursal]/page.tsx); acá solo
// vive la interacción.

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, UtensilsCrossed } from '@/components/icons'
import { cantidadDeProducto, nombreLinea, useCarrito, type EleccionProducto } from '@/lib/pedidos/carrito'
import { MAX_CANTIDAD_ITEM, MAX_ITEMS_PEDIDO } from '@/lib/pedidos/pedidos-validacion'
import { formatearPrecio } from '@/lib/utils/precio'
import type { CategoriaMenu, ProductoMenu } from '@/lib/sucursales/sucursales-publicas'
import { AvisoQuitados } from '@/components/carta/compartidos/AvisoQuitados'
import { BarraCarrito } from '@/components/carta/compartidos/BarraCarrito'
import { FotoProducto } from '@/components/carta/compartidos/FotoProducto'
import { NavCategorias, idSeccion } from './NavCategorias'
import { ModalProducto } from './ModalProducto'

// `aceptaPedidos` false (fuera de horario o en pausa): se puede mirar la carta, pero no agregar ni pedir.
export function MenuSucursal({ slug, categorias, aceptaPedidos = true }: { slug: string; categorias: CategoriaMenu[]; aceptaPedidos?: boolean }) {
  const carrito = useCarrito(slug)
  const { reconciliar } = carrito
  // Aviso visible (topes alcanzados) y anuncio solo para lectores de pantalla.
  const [aviso, setAviso] = useState<string | null>(null)
  const [anuncio, setAnuncio] = useState('')
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Producto con el modal abierto, con el nombre de su categoría (null = cerrado).
  const [elegido, setElegido] = useState<{ producto: ProductoMenu; categoria: string } | null>(null)

  // Con variaciones y extras: la carta puede reconciliar también las opciones.
  const productos = useMemo(() => categorias.flatMap((categoria) => categoria.productos), [categorias])

  // Al abrir el menú, el carrito guardado se pone al día: se sacan los productos (o las
  // opciones) que ya no se ofrecen y se actualizan nombres y precios.
  useEffect(() => {
    reconciliar(productos)
  }, [reconciliar, productos])

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current)
  }, [])

  function mostrarAviso(texto: string) {
    setAviso(texto)
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => setAviso(null), 4000)
  }

  function agregar(producto: ProductoMenu, eleccion: EleccionProducto) {
    const resultado = carrito.agregar(producto, eleccion)
    if (resultado === 'agregado' || resultado === 'limitado') {
      const variacion = producto.variaciones.find((opcion) => opcion.idVariacion === eleccion.idVariacion)
      const nombre = nombreLinea({
        nombre: producto.nombre,
        variacion: variacion?.nombre ?? null,
        extras: producto.extras.filter((extra) => eleccion.extras.includes(extra.idExtra)),
      })
      setAnuncio(`Agregaste ${eleccion.cantidad > 1 ? `${eleccion.cantidad} × ` : ''}${nombre} al carrito.`)
      if (resultado === 'limitado') {
        mostrarAviso(`Podés pedir hasta ${MAX_CANTIDAD_ITEM} unidades de cada combinación: dejamos ${MAX_CANTIDAD_ITEM}.`)
      }
    } else if (resultado === 'tope-cantidad') {
      mostrarAviso(`Podés pedir hasta ${MAX_CANTIDAD_ITEM} unidades de cada combinación.`)
    } else if (resultado === 'tope-lineas') {
      mostrarAviso(`Tu pedido puede tener hasta ${MAX_ITEMS_PEDIDO} productos distintos.`)
    } else {
      mostrarAviso('No pudimos agregar ese producto. Intentá de nuevo.')
    }
  }

  if (categorias.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center gap-3 px-4 py-16 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted shadow-sm">
          <UtensilsCrossed className="size-6" aria-hidden="true" />
        </span>
        <h2 className="text-lg font-semibold">Todavía no hay productos disponibles</h2>
        <p className="max-w-xs text-sm text-muted">Este local está actualizando su menú. Volvé a mirar en un rato.</p>
      </div>
    )
  }

  return (
    <>
      {categorias.length > 1 && <NavCategorias categorias={categorias} />}

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 pt-6 pb-32">
        <AvisoQuitados nombres={carrito.productosQuitados} vencio={carrito.vencio} onCerrar={carrito.descartarAviso} />

        {categorias.map((categoria) => (
          <section
            key={categoria.idCategoria}
            id={idSeccion(categoria.idCategoria)}
            data-categoria={categoria.idCategoria}
            aria-labelledby={`${idSeccion(categoria.idCategoria)}-titulo`}
            className="scroll-mt-20"
          >
            <h2
              id={`${idSeccion(categoria.idCategoria)}-titulo`}
              tabIndex={-1}
              className="mb-3 px-1 text-lg font-semibold outline-none"
            >
              {categoria.nombre}
            </h2>
            <ul className="divide-y divide-border/60 rounded-3xl bg-surface px-4 shadow-sm">
              {categoria.productos.map((producto, posicion) => {
                // Los combos vienen primero. Los subtítulos aparecen solo si la categoría
                // mezcla combos con productos sueltos.
                const esCombo = (producto.combo?.length ?? 0) > 0
                const mezcla = categoria.productos.some((p) => (p.combo?.length ?? 0) > 0)
                  && categoria.productos.some((p) => (p.combo?.length ?? 0) === 0)
                const anterior = categoria.productos[posicion - 1]
                // Una docena surtida no se lee como "combo": son los mismos productos, para armar.
                const sueltos = new Set(categoria.productos.filter((p) => (p.combo?.length ?? 0) === 0).map((p) => p.idProducto))
                const surtidos = categoria.productos.every((p) => (p.combo ?? [])
                  .every((grupo) => grupo.opciones.every((opcion) => sueltos.has(opcion.idProducto))))
                const subtitulo = mezcla && (anterior === undefined || (anterior.combo?.length ?? 0) > 0 !== esCombo)
                  ? (esCombo ? (surtidos ? 'Para armar' : 'Combos') : (surtidos ? 'Por unidad' : 'Individuales'))
                  : null
                const enCarrito = cantidadDeProducto(carrito.items, producto.idProducto)
                // La primera variación es la principal (la que más se pide): su precio final.
                const [principal, ...otras] = producto.variaciones
                return (
                  // Toda la tarjeta abre el modal: el botón "+" se estira sobre ella.
                  <Fragment key={producto.idProducto}>
                  {/* Sin línea debajo: la de arriba ya separa los bloques y dos quedan pegadas. */}
                  {subtitulo && <li className="border-b-0! pt-4 pb-1 text-sm font-semibold text-muted">{subtitulo}</li>}
                  <li className="relative flex items-center gap-3 py-4">
                    <FotoProducto nombre={producto.nombre} categoria={categoria.nombre} imagenUrl={producto.imagenUrl} className="size-20 shrink-0" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      {/* El nombre va entero: cortado, dos combos parecidos no se distinguen. La
                          descripción sí tiene tope y se lee completa en el modal. */}
                      <h3 className="leading-snug font-semibold break-words">{producto.nombre}</h3>
                      {producto.descripcion && (
                        <p className="line-clamp-2 text-sm font-normal text-muted">{producto.descripcion}</p>
                      )}
                      <p className="font-semibold text-accent tabular-nums">
                        {formatearPrecio(producto.precio + (principal?.precioAdicional ?? 0))}
                        {principal && <span className="ml-1.5 text-sm font-normal text-muted">{principal.nombre}</span>}
                      </p>
                      {otras.length > 0 && (
                        <p className="line-clamp-1 text-xs font-normal text-muted tabular-nums">
                          También:{' '}
                          {otras.map((opcion) => `${opcion.nombre} ${formatearPrecio(producto.precio + opcion.precioAdicional)}`).join(' · ')}
                        </p>
                      )}
                      {enCarrito > 0 && (
                        <p className="self-start rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent tabular-nums">
                          {enCarrito} en tu carrito
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setElegido({ producto, categoria: categoria.nombre })}
                      disabled={!aceptaPedidos}
                      aria-haspopup="dialog"
                      aria-label={`Agregar ${producto.nombre}${enCarrito > 0 ? ` (${enCarrito} en tu carrito)` : ''}`}
                      className={`flex size-11 shrink-0 items-center justify-center rounded-full transition-colors after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                        aceptaPedidos
                          ? 'cursor-pointer bg-accent-soft text-accent hover:bg-brand hover:text-on-brand'
                          : 'cursor-not-allowed bg-surface-muted text-muted opacity-60'
                      }`}
                    >
                      <Plus className="size-5" aria-hidden="true" />
                    </button>
                  </li>
                  </Fragment>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      <p className="sr-only" aria-live="polite">{anuncio}</p>
      <BarraCarrito slug={slug} cantidadTotal={carrito.cantidadTotal} total={carrito.total} aviso={aviso} bloqueada={!aceptaPedidos} />

      {elegido && aceptaPedidos && (
        <ModalProducto
          key={elegido.producto.idProducto}
          producto={elegido.producto}
          categoria={elegido.categoria}
          onAgregar={(eleccion) => agregar(elegido.producto, eleccion)}
          onCerrar={() => setElegido(null)}
        />
      )}
    </>
  )
}
