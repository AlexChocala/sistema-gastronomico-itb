'use client'

// Modal de un producto de la carta, en una columna: foto, nombre con precio, opción
// (variación), partes del combo, extras, unidades y aclaración; fijo abajo, "Agregar al
// pedido" con el total. <dialog> nativo: showModal() encierra el foco adentro, deja el resto de la
// página inerte y cierra con Esc; tocar el fondo o la X también cierra. Cerrar sin
// agregar no agrega nada.
//
// Las opciones solo se muestran si hay dos o más (la principal arranca elegida); con una
// sola, se nombra junto al precio. Cada vez se agrega una combinación: para pedir otra
// opción se vuelve a tocar el producto.
//
// Se monta al abrirse y se desmonta al cerrarse (el padre lo renderiza solo con un
// producto elegido): así cada apertura arranca de cero.
// En celular es una hoja que sube desde abajo; en pantallas anchas, una tarjeta centrada.
// El total es solo para mostrar: el precio lo decide
// el servidor al confirmar.

import { useEffect, useId, useRef, useState } from 'react'
import { Plus, X } from '@/components/icons'
import { estilosBoton } from '@/components/ui/Button'
import { Casilla } from '@/components/ui/Casilla'
import { Radio } from '@/components/ui/Radio'
import { SelectorCombo, recargoElegido } from '@/components/combos/SelectorCombo'
import { eleccionesIniciales, partePendiente } from '@/lib/combos/combos-reglas'
import type { EleccionProducto } from '@/lib/pedidos/carrito'
import { ejemploAclaracion } from '@/lib/productos/sugerencias-categorias'
import { MAX_ACLARACION_ITEM, MAX_CANTIDAD_ITEM, MAX_EXTRAS_ITEM } from '@/lib/pedidos/pedidos-validacion'
import type { ProductoMenu } from '@/lib/sucursales/sucursales-publicas'
import { formatearPrecio } from '@/lib/utils/precio'
import { FotoProducto } from '@/components/carta/compartidos/FotoProducto'
import { SelectorCantidad } from '@/components/carta/compartidos/SelectorCantidad'

// Filas separadas por una línea: toda la fila se puede tocar.
const claseFila = 'flex min-h-12 cursor-pointer items-center gap-3 py-2.5'
const claseLista = 'divide-y divide-border/60'

export function ModalProducto({ producto, categoria, inicial, onAgregar, onCerrar }: {
  producto: ProductoMenu
  categoria: string
  // Al editar una línea del carrito: la ventana abre con lo ya elegido y guarda cambios.
  inicial?: EleccionProducto
  onAgregar: (eleccion: EleccionProducto) => void
  onCerrar: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  const { variaciones } = producto
  // Arranca elegida la principal (la primera).
  const [idVariacion, setIdVariacion] = useState(inicial?.idVariacion ?? variaciones[0]?.idVariacion ?? null)
  const [cantidad, setCantidad] = useState(inicial?.cantidad ?? 1)
  const [extras, setExtras] = useState<number[]>(inicial?.extras ?? [])
  const [aclaracion, setAclaracion] = useState(inicial?.aclaracion ?? '')
  const [conAclaracion, setConAclaracion] = useState(Boolean(inicial?.aclaracion))
  const grupos = producto.combo ?? []
  const [elecciones, setElecciones] = useState(() => inicial?.combo ?? eleccionesIniciales(grupos))
  // Parte que faltaba al intentar agregar: se marca hasta que se complete.
  const [faltaEn, setFaltaEn] = useState<number | null>(null)
  const falta = partePendiente(grupos, elecciones)

  useEffect(() => {
    const elemento = dialogo.current
    if (!elemento) return
    if (!elemento.open) elemento.showModal()
    // El foco arranca en la ventana y no en la X, que quedaría resaltada al abrir.
    elemento.focus()
  }, [])

  const variacion = variaciones.find((opcion) => opcion.idVariacion === idVariacion)
  const precioOpcion = producto.precio + (variacion?.precioAdicional ?? 0)
  const precioExtras = producto.extras.reduce(
    (suma, extra) => (extras.includes(extra.idExtra) ? suma + extra.precioAdicional : suma),
    0,
  )
  const total = (precioOpcion + precioExtras + recargoElegido(grupos, elecciones)) * cantidad
  const topeExtras = extras.length >= MAX_EXTRAS_ITEM

  // close() dispara 'close', que avisa al padre (igual que Esc): un solo camino de cierre.
  function cerrar() {
    dialogo.current?.close()
  }

  function alternarExtra(idExtra: number) {
    setExtras((actuales) =>
      actuales.includes(idExtra) ? actuales.filter((id) => id !== idExtra) : [...actuales, idExtra],
    )
  }

  function agregar() {
    if (falta) {
      setFaltaEn(falta.grupo.idGrupo)
      document.getElementById(`${idTitulo}-parte-${falta.grupo.idGrupo}`)?.scrollIntoView({ block: 'center' })
      return
    }
    onAgregar({ idVariacion, extras, cantidad, aclaracion, ...(grupos.length > 0 ? { combo: elecciones } : {}) })
    cerrar()
  }

  return (
    <dialog
      ref={dialogo}
      tabIndex={-1}
      aria-labelledby={idTitulo}
      onClose={onCerrar}
      // El <dialog> no tiene padding: un clic directo sobre él es un clic en el fondo.
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) cerrar()
      }}
      className="mx-0 mt-auto mb-0 w-full select-none max-w-full overflow-hidden rounded-t-3xl bg-surface p-0 text-text shadow-xl outline-none transition-transform duration-200 ease-out backdrop:bg-overlay starting:translate-y-full motion-reduce:transition-none sm:m-auto sm:max-w-xl sm:rounded-3xl sm:transition-[opacity,translate] sm:starting:translate-y-4 sm:starting:opacity-0"
    >
      <div className="relative flex max-h-[90dvh] flex-col sm:max-h-[85dvh]">
        <button
          type="button"
          onClick={cerrar}
          aria-label="Cerrar"
          className="absolute top-3 left-3 z-10 flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface text-muted shadow-md hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        >
          <X className="size-5" aria-hidden="true" />
        </button>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          <FotoProducto nombre={producto.nombre} categoria={categoria} imagenUrl={producto.imagenUrl} className="mx-auto mt-4 size-48 shrink-0 sm:size-56" />

          <div className="flex shrink-0 flex-col gap-5 px-5 pt-4 pb-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 id={idTitulo} className="text-xl leading-snug font-semibold">{producto.nombre}</h2>
                {producto.descripcion && <p className="text-sm font-normal text-muted">{producto.descripcion}</p>}
              </div>
              {variaciones.length <= 1 && (
                <p className="shrink-0 text-right text-lg font-semibold text-accent tabular-nums">
                  {formatearPrecio(precioOpcion)}
                  {variacion && <span className="block text-sm font-normal text-muted">{variacion.nombre}</span>}
                </p>
              )}
            </div>

            {variaciones.length > 1 && (
              <fieldset>
                <legend className="mb-2 text-sm text-muted">Elegí una opción</legend>
                <div className={claseLista}>
                  {variaciones.map((opcion) => (
                    <label key={opcion.idVariacion} className={claseFila}>
                      <Radio
                        name={`${idTitulo}-opcion`}
                        checked={opcion.idVariacion === idVariacion}
                        onChange={() => setIdVariacion(opcion.idVariacion)}
                      />
                      <span className="min-w-0 flex-1">{opcion.nombre}</span>
                      <span className="shrink-0 text-sm text-muted tabular-nums">
                        {formatearPrecio(producto.precio + opcion.precioAdicional)}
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
              nombreCampos={idTitulo}
              ocultarIncluidos={Boolean(producto.descripcion)}
              pendiente={falta && falta.grupo.idGrupo === faltaEn ? faltaEn : null}
            />

            {producto.extras.length > 0 && (
              <fieldset>
                <legend className="mb-1 w-full rounded-2xl bg-bg px-3 py-2 text-sm font-semibold">Extras <span className="font-normal text-muted">(opcional)</span></legend>
                <div className={claseLista}>
                  {producto.extras.map((extra) => {
                    const elegido = extras.includes(extra.idExtra)
                    // La API acepta hasta MAX_EXTRAS_ITEM extras por línea.
                    const bloqueado = !elegido && topeExtras
                    return (
                      <label key={extra.idExtra} className={`${claseFila} ${bloqueado ? 'cursor-not-allowed opacity-50' : ''}`}>
                        <Casilla checked={elegido} disabled={bloqueado} onChange={() => alternarExtra(extra.idExtra)} />
                        <span className="min-w-0 flex-1">{extra.nombre}</span>
                        <span className="shrink-0 text-sm text-muted tabular-nums">+{formatearPrecio(extra.precioAdicional)}</span>
                      </label>
                    )
                  })}
                </div>
                {topeExtras && producto.extras.length > MAX_EXTRAS_ITEM && (
                  <p className="mt-2 text-xs font-normal text-muted">Podés elegir hasta {MAX_EXTRAS_ITEM} extras.</p>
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

            {/* Al final: primero se eligen las opciones. Es una sola fila hasta que se toca. */}
            {producto.permiteAclaraciones && (
              // shrink-0: en pantallas anchas la columna se desplaza y no debe aplastar el campo.
              <div className="shrink-0">
                {conAclaracion ? (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor={`${idTitulo}-aclaracion`} className="text-sm text-muted">Aclaración (opcional)</label>
                    <input
                      id={`${idTitulo}-aclaracion`}
                      type="text"
                      value={aclaracion}
                      // Aparece recién al tocar el botón: ahí se quiere escribir. Si ya venía
                      // escrita (al editar), no se abre el teclado solo.
                      autoFocus={!inicial?.aclaracion}
                      onChange={(evento) => setAclaracion(evento.target.value)}
                      maxLength={MAX_ACLARACION_ITEM}
                      placeholder={`Ej: ${ejemploAclaracion(categoria)}`}
                      autoComplete="off"
                      aria-describedby={`${idTitulo}-aclaracion-ayuda`}
                      className="w-full rounded-full border border-border bg-surface px-4 py-2.5 text-base outline-none focus:border-accent"
                    />
                    <p id={`${idTitulo}-aclaracion-ayuda`} className="flex justify-between gap-3 text-xs font-normal text-muted">
                      {/* Lo que se cobra se elige en Extras: acá no se piden agregados. */}
                      <span>No cambia el precio.</span>
                      <span className="tabular-nums">{aclaracion.length}/{MAX_ACLARACION_ITEM}</span>
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConAclaracion(true)}
                    className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border border-border px-4 text-left text-accent focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <Plus className="size-5 shrink-0" aria-hidden="true" />
                    Agregar aclaración
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Pie fijo: "Agregar al pedido" con el total, a todo el ancho. */}
        <div className="border-t border-border/60 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={agregar}
            // Se ve bloqueado hasta completar lo obligatorio, pero se puede tocar: lleva a lo que falta.
            aria-disabled={falta !== null}
            className={`${estilosBoton({ tamano: 'grande' })} w-full justify-between! px-5! transition-opacity ${falta ? 'cursor-not-allowed! opacity-50' : ''}`}
          >
            {/* En celular se acorta para que el total entre al lado. */}
            {falta && falta.grupo.cantidad > 1
              // En un surtido se dice cuántas faltan antes de tocar el botón.
              ? <span>{falta.faltan === 1 ? 'Te falta 1' : `Te faltan ${falta.faltan}`}</span>
              : <span>{inicial ? 'Guardar cambios' : 'Agregar al pedido'}</span>}
            <span className="font-bold whitespace-nowrap tabular-nums">{formatearPrecio(total)}</span>
          </button>
        </div>
      </div>
    </dialog>
  )
}
