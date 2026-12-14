'use client'

// La lista de una parte del combo, en la misma ventana. Lo que viene fijo: cuántos lleva de
// cada producto (los tamaños salen solos y el más barato viene incluido). Lo que elige el
// cliente (bebidas, empanadas): cuántos, y se destilda lo que no entra, como las cervezas.

import { MAX_PRECIO } from '@/lib/productos/productos-validacion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Minus, Plus } from '@/components/icons'
import { CrearProductoRapido } from '@/components/productos/CrearProductoRapido'
import { Casilla } from '@/components/ui/Casilla'
import { Interruptor } from '@/components/ui/Interruptor'
import { claseBotonIcono, claseBotonTexto } from '@/components/ui/estilos-formulario'
import {
  alternarPermitido, extraDe, permitidosDe, ponerExtra, tamanosDe,
  type FilaParte, type FilaProducto, type ProductoParaCombo,
} from '@/lib/combos/combos-formulario'
import { MAX_UNIDADES_GRUPO } from '@/lib/combos/combos-reglas'

type Categoria = { idCategoria: number; nombre: string; nombresVariaciones?: string[] }

// Sin fondo gris al pasar el mouse: responde con el naranja y se hunde apenas al tocarlo.
const claseBotonCantidad = `${claseBotonIcono} size-8! shrink-0 border transition-[color,background-color,border-color,scale]! enabled:active:scale-92`

function FilaCantidad({ texto, cantidad, minimo = 0, onCambiar, children }: {
  texto: string
  cantidad: number
  minimo?: number
  onCambiar: (cantidad: number) => void
  // Lo que depende de esta fila (los tamaños), pegado abajo de ella.
  children?: ReactNode
}) {
  const limitar = (nueva: number) => onCambiar(Math.min(MAX_UNIDADES_GRUPO, Math.max(minimo, Math.floor(nueva) || 0)))
  return (
    <li className="flex flex-col gap-2 py-2">
      <div className="flex items-center justify-between gap-3">
      <span className={`min-w-0 text-sm ${cantidad > 0 ? 'font-medium' : ''}`}>{texto}</span>
      <div role="group" aria-label={`Cantidad de ${texto}`} className="flex shrink-0 items-center gap-1">
        <button type="button" aria-label={`Quitar uno de ${texto}`} disabled={cantidad <= minimo} onClick={() => limitar(cantidad - 1)}
          className={`${claseBotonCantidad} border-border text-muted enabled:hover:border-accent enabled:hover:text-accent ${cantidad > 0 ? '' : 'invisible'}`}>
          <Minus className="size-3.5" />
        </button>
        <input
          type="number" min={minimo} max={MAX_UNIDADES_GRUPO} value={String(cantidad)} aria-label={`Cantidad de ${texto}`}
          onFocus={(evento) => evento.target.select()} onChange={(evento) => limitar(Number(evento.target.value))}
          className={`w-8 [appearance:textfield] bg-transparent text-center text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none ${cantidad > 0 ? 'font-medium' : 'text-muted'}`}
        />
        <button type="button" aria-label={`Sumar uno de ${texto}`} disabled={cantidad >= MAX_UNIDADES_GRUPO} onClick={() => limitar(cantidad + 1)}
          className={`${claseBotonCantidad} ${cantidad > 0
            ? 'border-brand bg-brand text-on-brand enabled:hover:border-brand-hover enabled:hover:bg-brand-hover'
            : 'border-accent text-accent enabled:hover:bg-brand enabled:hover:text-on-brand'}`}>
          <Plus className="size-3.5" />
        </button>
      </div>
      </div>
      {children}
    </li>
  )
}

// Cuánto se paga de más, editable.
function CampoExtra({ etiqueta, valor, onCambiar }: { etiqueta: string; valor: string; onCambiar: (valor: string) => void }) {
  return (
    <label className="flex h-8 w-28 shrink-0 items-center gap-1 rounded-full border border-border px-3 text-muted transition-colors focus-within:border-accent">
      <span className="shrink-0 whitespace-nowrap">+ $</span>
      <input
        type="number" min={0} max={MAX_PRECIO} step="0.01" inputMode="decimal" aria-label={etiqueta} value={valor}
        onChange={(evento) => onCambiar(evento.target.value)}
        className="w-full min-w-0 [appearance:textfield] bg-transparent text-right text-text outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  )
}

// Los tamaños de un producto que viene fijo y cuánto suma cada uno.
function Tamanos({ fila, producto, onRecargo }: {
  fila: FilaProducto
  producto: ProductoParaCombo
  onRecargo: (clave: number, valor: string) => void
}) {
  return (
    <ul className="mb-1 ml-1.5 border-l-2 border-accent-soft pl-3.5 text-sm">
      {tamanosDe(producto).map((tamano, indice) => {
        const clave = tamano.idVariacion ?? 0
        const incluido = indice === 0 && !Number(fila.recargos[clave] ?? 0)
        return (
          <li key={clave} className="flex min-h-10 items-center justify-between gap-2 py-1">
            <span className="min-w-0">{tamano.nombre}</span>
            {incluido ? (
              <span className="shrink-0 rounded-full bg-success-surface px-2.5 py-0.5 text-xs text-success">Incluido</span>
            ) : (
              <CampoExtra etiqueta={`Recargo de ${producto.nombre} ${tamano.nombre}`}
                valor={fila.recargos[clave] ?? String(tamano.sugerido)} onCambiar={(valor) => onRecargo(clave, valor)} />
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function ElegirParte({ parte, categoria, productos, idSucursales, onCambiar, onProductoCreado }: {
  parte: FilaParte
  categoria?: Categoria
  productos: ProductoParaCombo[]
  idSucursales: number[]
  // Recibe una función: al crear un producto la respuesta llega después.
  onCambiar: (cambio: (parte: FilaParte) => FilaParte) => void
  onProductoCreado: (producto: ProductoParaCombo) => void
}) {
  const [creando, setCreando] = useState(false)
  const arriba = useRef<HTMLDivElement>(null)
  // La ventana puede venir desplazada desde el combo: la lista arranca desde arriba.
  // Con llaves: en navegadores nuevos scrollIntoView devuelve una promesa, y React la
  // tomaría como la limpieza del efecto.
  useEffect(() => {
    arriba.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  const { cliente, origen } = parte
  const cantidades = new Map(parte.productos.map((fila) => [fila.idProducto, fila.cantidad]))
  const permitidos = new Set(permitidosDe(parte, productos).map((p) => p.idProducto))
  const opciones = productos.filter((p) => p.categoria.idCategoria === origen
    || (cliente ? permitidos.has(p.idProducto) : cantidades.has(p.idProducto)))

  const poner = (idProducto: number, cantidad: number) => onCambiar((actual) => {
    const anterior = actual.productos.find((f) => f.idProducto === idProducto)
    const fila = { idProducto, recargos: anterior?.recargos ?? {}, cantidad }
    const filas = anterior ? actual.productos.map((f) => (f === anterior ? fila : f)) : [...actual.productos, fila]
    return { ...actual, productos: filas.filter((f) => f.cantidad > 0) }
  })

  return (
    <div ref={arriba} className="flex flex-col gap-3">
      {cliente ? (
        <>
          <ul>
            <FilaCantidad texto="Cuántos elige" cantidad={cliente.cantidad} minimo={1}
              onCambiar={(cantidad) => onCambiar((actual) => (actual.cliente ? { ...actual, cliente: { ...actual.cliente, cantidad } } : actual))} />
          </ul>
          {permitidos.size > 1 && (
            <div className="flex items-center justify-between gap-3 border-y border-border/60 py-3 text-sm font-medium">
              Todos al mismo precio
              <Interruptor etiqueta="Todos al mismo precio" activo={cliente.sinRecargo === true}
                onCambiar={(sinRecargo) => onCambiar((actual) => (actual.cliente ? { ...actual, cliente: { ...actual.cliente, sinRecargo } } : actual))} />
            </div>
          )}
          {opciones.length > 0 && <p className="text-xs text-muted">Entre estos:</p>}
          <ul className="divide-y divide-border/60">
            {opciones.map((producto) => {
              const elegido = permitidos.has(producto.idProducto)
              const id = `permitido-${parte.id}-${producto.idProducto}`
              return (
                <li key={producto.idProducto} className="flex min-h-12 items-center gap-3 text-sm">
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer py-3">{producto.nombre}</label>
                  {!cliente.sinRecargo && elegido && permitidos.size > 1 && (
                    <CampoExtra etiqueta={`Extra de ${producto.nombre}`} valor={extraDe(parte, producto, productos)}
                      onCambiar={(valor) => onCambiar((actual) => ponerExtra(actual, producto, valor))} />
                  )}
                  <Casilla id={id} checked={elegido}
                    onChange={() => onCambiar((actual) => alternarPermitido(actual, producto.idProducto, productos))} />
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <>
          <ul className="divide-y divide-border/60">
            {opciones.map((producto) => {
              const fila = parte.productos.find((f) => f.idProducto === producto.idProducto)
              return (
                <FilaCantidad key={producto.idProducto} texto={producto.nombre} cantidad={fila?.cantidad ?? 0}
                  onCambiar={(cantidad) => poner(producto.idProducto, cantidad)}>
                  {fila && producto.variaciones.length > 0 && (
                    <Tamanos fila={fila} producto={producto}
                      onRecargo={(clave, valor) => onCambiar((actual) => ({
                        ...actual,
                        productos: actual.productos.map((f) => (f.idProducto === fila.idProducto
                          ? { ...f, recargos: { ...f.recargos, [clave]: valor } }
                          : f)),
                      }))} />
                  )}
                </FilaCantidad>
              )
            })}
          </ul>
        </>
      )}

      {categoria && !creando && (
        <button type="button" onClick={() => setCreando(true)} className={claseBotonTexto}>
          <Plus className="size-4" />
          Crear otro
        </button>
      )}

      {categoria && creando && (
        <CrearProductoRapido
          categoria={categoria} idSucursales={idSucursales} onCancelar={() => setCreando(false)}
          onCreado={(producto) => {
            onProductoCreado(producto)
            // En una lista elegida a mano, el nuevo entra tildado.
            if (!cliente) poner(producto.idProducto, 1)
            else if (cliente.permitidos) {
              onCambiar((actual) => (actual.cliente?.permitidos
                ? { ...actual, cliente: { ...actual.cliente, permitidos: [...actual.cliente.permitidos, producto.idProducto] } }
                : actual))
            }
            setCreando(false)
          }}
        />
      )}
    </div>
  )
}
