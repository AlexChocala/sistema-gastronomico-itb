'use client'

// Elección de las partes de un combo, igual en la carta, en Caja y al agregar productos a
// un pedido: la parte fija se muestra incluida; si se elige una, botones; si se eligen
// varias, contadores (se puede repetir) con cuántas van. Cuando el administrador permite
// combinar, se marca cada producto y se elige un solo tamaño de cada uno.

import { Check, Minus, Plus } from '@/components/icons'
import { Radio } from '@/components/ui/Radio'
import { Casilla } from '@/components/ui/Casilla'
import { cambiarEleccionCombo, esParteFija, unidadesElegidas, type EleccionCombo, type GrupoCombo } from '@/lib/combos/combos-reglas'
import { formatearPrecio } from '@/lib/utils/precio'

// Lo que suma al precio del combo lo elegido hasta ahora.
export function recargoElegido(grupos: GrupoCombo[], elecciones: EleccionCombo[]) {
  return grupos.reduce((total, grupo) => total + grupo.opciones.reduce((suma, opcion) => (
    suma + opcion.recargo * (elecciones.find((e) => e.idOpcion === opcion.idOpcion)?.cantidad ?? 0)
  ), 0), 0)
}

// Las opciones de una parte, agrupadas por producto (cada tamaño es una opción).
function porProducto(grupo: GrupoCombo) {
  return [...Map.groupBy(grupo.opciones, (opcion) => opcion.idProducto).values()]
}

// select-none: tocar rápido − o + no tiene que marcar el texto de la fila.
const claseFila = 'flex min-h-12 select-none items-center gap-3 py-2'
const claseLista = 'divide-y divide-border/60'
const claseContador =
  'flex size-9 cursor-pointer items-center justify-center rounded-full bg-accent-soft text-accent transition-colors hover:bg-brand hover:text-on-brand focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40 disabled:hover:bg-accent-soft disabled:hover:text-accent'

export function SelectorCombo({ grupos, elecciones, onCambiar, nombreCampos, pendiente, ocultarIncluidos = false }: {
  grupos: GrupoCombo[]
  elecciones: EleccionCombo[]
  onCambiar: (elecciones: EleccionCombo[]) => void
  // Prefijo único para los radios y los anclajes de cada parte.
  nombreCampos: string
  // La parte que se pidió completar al intentar agregar (null = ninguna).
  pendiente: number | null
  // No repetir lo que viene fijo cuando ya se leyó arriba, en la descripción del combo.
  ocultarIncluidos?: boolean
}) {
  const cantidadDe = (idOpcion: number) => elecciones.find((e) => e.idOpcion === idOpcion)?.cantidad ?? 0

  // Deja la opción en `cantidad` (0 la quita) sin tocar las demás.
  function fijar(idOpcion: number, cantidad: number) {
    const resto = elecciones.filter((e) => e.idOpcion !== idOpcion)
    onCambiar(cantidad > 0 ? [...resto, { idOpcion, cantidad }] : resto)
  }

  function elegirUna(grupo: GrupoCombo, idOpcion: number, seleccionar = true) {
    onCambiar(cambiarEleccionCombo(grupo, elecciones, idOpcion, seleccionar))
  }

  const textoRecargo = (recargo: number) => (recargo > 0 ? `+ ${formatearPrecio(recargo)}` : 'Incluido')

  return (
    <>
      {grupos.map((grupo) => {
        const elegidas = unidadesElegidas(grupo, elecciones)
        const completa = grupo.permiteCombinar ? elegidas >= 1 : elegidas === grupo.cantidad
        const falta = !completa && pendiente === grupo.idGrupo
        if (esParteFija(grupo)) {
          const [opcion] = grupo.opciones
          // Si suma precio se muestra igual: no puede haber un cobro que no se vea.
          if (ocultarIncluidos && opcion.recargo === 0) return null
          return (
            <div key={grupo.idGrupo} className="flex shrink-0 items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <p>
                <span className="text-muted">Incluye </span>
                {grupo.cantidad > 1 && `${grupo.cantidad} × `}{opcion.nombre}
                {opcion.recargo > 0 && <span className="text-muted"> (+ {formatearPrecio(opcion.recargo * grupo.cantidad)})</span>}
              </p>
            </div>
          )
        }
        return (
          <fieldset key={grupo.idGrupo} id={`${nombreCampos}-parte-${grupo.idGrupo}`} className="shrink-0 scroll-mt-4">
            <legend className="mb-1 flex w-full items-center justify-between gap-3 rounded-2xl bg-bg px-3 py-2 text-sm">
              <span className="flex flex-col">
                <span className="font-semibold">{grupo.nombre}</span>
                <span className="font-normal text-muted">{grupo.permiteCombinar ? 'Elegí uno o varios' : `Elegí ${grupo.cantidad}`}</span>
              </span>
              {/* Solo se avisa lo que falta: con la opción marcada ya se ve que está elegida. */}
              <span aria-live="polite" className="shrink-0 font-normal tabular-nums">
                {!grupo.permiteCombinar && grupo.cantidad > 1 ? (
                  <span className={falta ? 'text-danger' : 'text-muted'}>
                    {falta ? `Te ${grupo.cantidad - elegidas === 1 ? 'falta' : 'faltan'} ${grupo.cantidad - elegidas}` : `${elegidas} de ${grupo.cantidad}`}
                  </span>
                ) : !completa && (
                  <span className={`rounded-full px-2.5 py-1 text-xs ${falta ? 'bg-danger/10 text-danger' : 'bg-accent-soft text-accent'}`}>
                    Obligatorio
                  </span>
                )}
              </span>
            </legend>
            <div className={claseLista}>
              {grupo.cantidad === 1 && porProducto(grupo).map((opciones, _, productos) => {
                // Si la parte es un solo producto, se eligen directamente sus tamaños.
                if (!grupo.permiteCombinar && productos.length === 1) {
                  return opciones.map((opcion) => (
                    <label key={opcion.idOpcion} className={`${claseFila} cursor-pointer`}>
                      <Radio name={`${nombreCampos}-${grupo.idGrupo}`} checked={cantidadDe(opcion.idOpcion) === 1} onChange={() => elegirUna(grupo, opcion.idOpcion)} />
                      <span className="min-w-0 flex-1">{opcion.tamano ?? opcion.nombre}</span>
                      <span className="shrink-0 text-sm text-muted tabular-nums">{textoRecargo(opcion.recargo)}</span>
                    </label>
                  ))
                }
                // Con varios: primero el producto; recién ahí aparecen sus tamaños.
                const elegida = opciones.find((opcion) => cantidadDe(opcion.idOpcion) === 1)
                const [base] = opciones
                const conTamanos = opciones.length > 1
                return (
                  <div key={base.idProducto}>
                    <label className={`${claseFila} cursor-pointer`}>
                      {grupo.permiteCombinar ? (
                        <Casilla
                          checked={elegida !== undefined}
                          onChange={(evento) => elegirUna(grupo, (elegida ?? opciones.find((o) => o.predeterminada) ?? base).idOpcion, evento.target.checked)}
                        />
                      ) : (
                        <Radio
                          name={`${nombreCampos}-${grupo.idGrupo}`}
                          checked={elegida !== undefined}
                          onChange={() => elegirUna(grupo, (opciones.find((o) => o.predeterminada) ?? base).idOpcion)}
                        />
                      )}
                      <span className="min-w-0 flex-1">{base.producto ?? base.nombre}</span>
                      <span className="shrink-0 text-sm text-muted tabular-nums">{textoRecargo((elegida ?? base).recargo)}</span>
                    </label>
                    {elegida && conTamanos && (
                      <div role="group" aria-label={`Tamaño de ${base.producto}`} className="flex flex-wrap gap-2 pb-3 pl-8">
                        {opciones.map((opcion) => (
                          <button
                            key={opcion.idOpcion}
                            type="button"
                            onClick={() => elegirUna(grupo, opcion.idOpcion)}
                            aria-pressed={opcion === elegida}
                            className={`min-h-10 cursor-pointer rounded-full border-2 px-4 text-sm transition-colors ${opcion === elegida ? 'border-accent bg-accent-soft' : 'border-border text-muted hover:border-accent'}`}
                          >
                            {opcion.tamano}{opcion.recargo > 0 && ` + ${formatearPrecio(opcion.recargo)}`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              {grupo.cantidad > 1 && grupo.opciones.map((opcion) => {
                const cantidad = cantidadDe(opcion.idOpcion)
                return (
                  <div key={opcion.idOpcion} className={claseFila}>
                    <span className="min-w-0 flex-1">
                      {opcion.nombre}
                      {opcion.recargo > 0 && <span className="block text-xs text-muted tabular-nums">+ {formatearPrecio(opcion.recargo)} c/u</span>}
                    </span>
                    <button type="button" onClick={() => fijar(opcion.idOpcion, cantidad - 1)} disabled={cantidad === 0} aria-label={`Quitar una de ${opcion.nombre}`} className={claseContador}>
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <span className="w-6 text-center tabular-nums">{cantidad}</span>
                    <button type="button" onClick={() => fijar(opcion.idOpcion, cantidad + 1)} disabled={elegidas >= grupo.cantidad} aria-label={`Sumar una de ${opcion.nombre}`} className={claseContador}>
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </>
  )
}
