'use client'

// Qué incluye un combo, dentro del formulario de producto: se eligen productos y listo. Los
// tamaños aparecen solos con su diferencia de precio. Si una parte tiene un producto sin
// tamaños, viene incluido; si hay algo para elegir, elige el cliente.

import { Trash2, X } from '@/components/icons'
import { Casilla } from '@/components/ui/Casilla'
import { claseBotonIcono, claseCampo } from '@/components/ui/estilos-formulario'
import { parteNueva, parteSurtida, resumenParte, tamanosDe, type FilaParte, type ProductoParaCombo } from '@/lib/combos/combos-formulario'
import { MAX_GRUPOS_COMBO, MAX_NOMBRE_GRUPO, MAX_UNIDADES_GRUPO } from '@/lib/combos/combos-reglas'

type Categoria = { idCategoria: number; nombre: string }

// Las categorías que tienen productos para ofrecer como surtido.
function categoriasDe(productos: ProductoParaCombo[]): Categoria[] {
  const porId = new Map<number, Categoria>()
  for (const { categoria } of productos) {
    if (categoria.idCategoria) porId.set(categoria.idCategoria, { idCategoria: categoria.idCategoria, nombre: categoria.nombre })
  }
  return [...porId.values()]
}

// Desplegable que solo sirve para agregar: vuelve a quedar sin nada elegido. Con
// `onSurtido` ofrece además "todos los de una categoría" (docenas, sándwiches).
function AgregarProducto({ etiqueta, productos, onAgregar, onSurtido }: {
  etiqueta: string
  productos: ProductoParaCombo[]
  onAgregar: (producto: ProductoParaCombo) => void
  onSurtido?: (categoria: Categoria) => void
}) {
  const categorias = [...new Set(productos.map((producto) => producto.categoria.nombre))]
  return (
    <select
      value="" aria-label={etiqueta} className={`${claseCampo} cursor-pointer text-accent`}
      onChange={(evento) => {
        const [tipo, id] = evento.target.value.split(':')
        if (tipo === 'surtido') {
          const categoria = categoriasDe(productos).find((c) => String(c.idCategoria) === id)
          if (categoria) onSurtido?.(categoria)
          return
        }
        const producto = productos.find((p) => String(p.idProducto) === evento.target.value)
        if (producto) onAgregar(producto)
      }}
    >
      <option value="">{etiqueta}</option>
      {onSurtido && (
        <optgroup label="Surtido a elección (docenas)">
          {categoriasDe(productos).map((categoria) => (
            <option key={categoria.idCategoria} value={`surtido:${categoria.idCategoria}`}>Todos los de {categoria.nombre}</option>
          ))}
        </optgroup>
      )}
      {categorias.map((categoria) => (
        <optgroup key={categoria} label={categoria}>
          {productos.filter((p) => p.categoria.nombre === categoria).map((p) => (
            <option key={p.idProducto} value={p.idProducto}>{p.nombre}</option>
          ))}
        </optgroup>
      ))}
    </select>
  )
}

// "+ $ [800]": la diferencia de precio, ya cargada con la sugerida.
function CampoRecargo({ etiqueta, valor, sugerido, onCambiar }: {
  etiqueta: string
  valor: string | undefined
  sugerido: number
  onCambiar: (valor: string) => void
}) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-muted">
      + $
      <input
        type="number" min={0} step="0.01" inputMode="decimal" aria-label={etiqueta}
        value={valor ?? String(sugerido)} onChange={(evento) => onCambiar(evento.target.value)}
        className={`${claseCampo} w-24! py-1.5! text-right`}
      />
    </span>
  )
}

export function CampoCombo({ partes, productos, onCambiar, deshabilitado }: {
  partes: FilaParte[]
  productos: ProductoParaCombo[]
  onCambiar: (partes: FilaParte[]) => void
  deshabilitado: boolean
}) {
  const cambiarParte = (id: number, cambio: Partial<FilaParte>) =>
    onCambiar(partes.map((parte) => (parte.id === id ? { ...parte, ...cambio } : parte)))

  return (
    <fieldset className="flex flex-col gap-3" disabled={deshabilitado}>
      <legend className="mb-1 text-sm">Qué incluye <span className="text-muted">(solo combos y docenas)</span></legend>

      {partes.map((parte) => (
        <div key={parte.id} className="flex flex-col gap-3 rounded-2xl bg-bg p-3">
          <div className="flex items-center gap-2">
            <input
              value={parte.nombre} maxLength={MAX_NOMBRE_GRUPO} aria-label="Nombre de esta parte"
              className={`${claseCampo} min-w-0 flex-1`} onChange={(e) => cambiarParte(parte.id, { nombre: e.target.value })}
            />
            <label className="flex shrink-0 items-center gap-1.5 text-sm text-muted">
              Cantidad
              <input
                type="number" min={1} max={MAX_UNIDADES_GRUPO} value={parte.cantidad} disabled={parte.permiteCombinar === true} className={`${claseCampo} w-16! text-center`}
                onChange={(e) => cambiarParte(parte.id, { cantidad: e.target.value })}
              />
            </label>
            <button
              type="button" aria-label={`Quitar ${parte.nombre}`} title="Quitar"
              onClick={() => onCambiar(partes.filter((p) => p.id !== parte.id))}
              className={`${claseBotonIcono} text-muted hover:text-danger`}
            >
              <Trash2 className="size-4" />
            </button>
          </div>

          <p className="px-1 text-xs text-muted">{resumenParte(parte, productos)}</p>

          {!parte.idCategoria && (<>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Casilla checked={parte.permiteCombinar === true} onChange={(e) => cambiarParte(parte.id, {
              permiteCombinar: e.target.checked, ...(e.target.checked ? { cantidad: '1' } : {}),
            })} />
            <span>Permitir elegir varios productos</span>
          </label>

          <ul className="divide-y divide-border/60 rounded-2xl bg-surface px-3 text-sm">
            {parte.productos.map((fila) => {
              const producto = productos.find((p) => p.idProducto === fila.idProducto)
              if (!producto) return null
              const tamanos = tamanosDe(producto)
              const conTamanos = tamanos[0].idVariacion !== null
              const cambiarRecargo = (clave: number, valor: string) => cambiarParte(parte.id, {
                productos: parte.productos.map((p) => (p === fila ? { ...p, recargos: { ...p.recargos, [clave]: valor } } : p)),
              })
              return (
                <li key={fila.idProducto} className="flex flex-col gap-2 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">{producto.nombre}</span>
                    {/* Sin tamaños, solo tiene sentido cobrar de más si hay otro para elegir. */}
                    {!conTamanos && parte.productos.length > 1 && (
                      <CampoRecargo
                        etiqueta={`Recargo de ${producto.nombre}`} valor={fila.recargos[0]} sugerido={0}
                        onCambiar={(valor) => cambiarRecargo(0, valor)}
                      />
                    )}
                    <button
                      type="button" aria-label={`Quitar ${producto.nombre}`}
                      onClick={() => {
                        const quedan = parte.productos.filter((p) => p !== fila)
                        if (quedan.length === 0) onCambiar(partes.filter((p) => p.id !== parte.id))
                        else cambiarParte(parte.id, { productos: quedan })
                      }}
                      className={`${claseBotonIcono} text-muted hover:text-danger`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  {conTamanos && tamanos.map((tamano) => (
                    <div key={tamano.idVariacion} className="flex items-center justify-between gap-2 pl-3">
                      <span className="text-muted">{tamano.nombre}</span>
                      <CampoRecargo
                        etiqueta={`Recargo de ${producto.nombre} ${tamano.nombre}`}
                        valor={fila.recargos[tamano.idVariacion ?? 0]} sugerido={tamano.sugerido}
                        onCambiar={(valor) => cambiarRecargo(tamano.idVariacion ?? 0, valor)}
                      />
                    </div>
                  ))}
                </li>
              )
            })}
          </ul>

          <AgregarProducto
            etiqueta="+ Sumar otro para que elija"
            productos={productos.filter((p) => !parte.productos.some((f) => f.idProducto === p.idProducto))}
            onAgregar={(producto) => cambiarParte(parte.id, { productos: [...parte.productos, { idProducto: producto.idProducto, recargos: {} }] })}
          />
          </>)}
        </div>
      ))}

      {partes.length < MAX_GRUPOS_COMBO && (
        <AgregarProducto
          etiqueta={partes.length === 0 ? '+ Agregar lo que incluye' : '+ Agregar otra cosa que incluye'}
          productos={productos}
          onAgregar={(producto) => onCambiar([...partes, parteNueva(producto, partes)])}
          onSurtido={(categoria) => onCambiar([...partes, parteSurtida(categoria, partes)])}
        />
      )}
    </fieldset>
  )
}
