'use client'

// Cargar un producto que todavía no está en la carta, sin salir del combo. Queda como un
// producto más de su categoría, en las mismas sucursales que el combo. Si la categoría
// tiene tamaños, se pide el precio de cada uno (vacío = no se vende). Va dentro de un
// <form>: Enter crea el producto.

import { MAX_PRECIO } from '@/lib/productos/productos-validacion'
import { useState, type KeyboardEvent } from 'react'
import { claseBotonCrear, claseCampoCompacto } from '@/components/ui/estilos-formulario'
import { PanelCreacionRapida } from '@/components/ui/PanelCreacionRapida'
import type { ProductoParaCombo } from '@/lib/combos/combos-formulario'
import { armarVariaciones, nuevaClave } from '@/lib/productos/variaciones-formulario'

interface CrearProductoRapidoProps {
  categoria: { idCategoria: number; nombre: string; nombresVariaciones?: string[] }
  idSucursales: number[]
  onCreado: (producto: ProductoParaCombo) => void
  onCancelar: () => void
}

type Respuesta = {
  error?: string
  producto?: { idProducto: number; nombre: string; precio: number; variaciones: ProductoParaCombo['variaciones'] }
}

export function CrearProductoRapido({ categoria, idSucursales, onCreado, onCancelar }: CrearProductoRapidoProps) {
  const tamanos = categoria.nombresVariaciones ?? []
  const [nombre, setNombre] = useState('')
  // Un precio por tamaño, o uno solo si la categoría no tiene tamaños.
  const [precios, setPrecios] = useState<string[]>(() => tamanos.map(() => ''))
  const [precio, setPrecio] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')

  const valido = nombre.trim() !== '' && (tamanos.length > 0 ? precios.some((valor) => Number(valor) > 0) : Number(precio) > 0)

  async function crear() {
    if (!valido || creando) return
    if (idSucursales.length === 0) {
      setError('Elegí primero en qué sucursales se vende el combo.')
      return
    }
    const variaciones = armarVariaciones(tamanos.map((tamano, indice) => ({
      clave: nuevaClave(), nombre: tamano, precio: precios[indice], elegida: precios[indice] !== '', propia: false,
    })))
    if ('error' in variaciones) {
      setError(variaciones.error)
      return
    }
    setCreando(true)
    setError('')
    try {
      const respuesta = await fetch('/api/productos/gestion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombre.trim(), precio: variaciones.precio ?? Number(precio), idCategoria: categoria.idCategoria,
          idSucursales, idExtras: [], variaciones: variaciones.variaciones,
        }),
      })
      const datos = await respuesta.json() as Respuesta
      if (!respuesta.ok || !datos.producto) throw new Error(datos.error || 'No se pudo crear el producto.')
      onCreado({
        idProducto: datos.producto.idProducto,
        nombre: datos.producto.nombre,
        precio: Number(datos.producto.precio),
        categoria: { idCategoria: categoria.idCategoria, nombre: categoria.nombre },
        variaciones: datos.producto.variaciones,
      })
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo crear el producto.')
      setCreando(false)
    }
  }

  function crearConEnter(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key !== 'Enter') return
    evento.preventDefault()
    void crear()
  }

  const campoPrecio = (etiqueta: string, valor: string, onCambiar: (valor: string) => void) => (
    <label key={etiqueta} className="flex w-28 flex-col gap-1 text-xs text-muted">
      {etiqueta}
      <input
        type="number" inputMode="decimal" min="0.01" max={MAX_PRECIO} step="0.01" placeholder="$" value={valor} disabled={creando}
        onChange={(evento) => onCambiar(evento.target.value)} onKeyDown={crearConEnter}
        className={`${claseCampoCompacto} w-full text-sm text-text`}
      />
    </label>
  )

  return (
    <PanelCreacionRapida
      titulo={`Nuevo en ${categoria.nombre}`}
      nota="También queda en tu carta."
      onCancelar={onCancelar}
      ocupado={creando}
      error={error}
    >
      <div className="flex flex-wrap items-end gap-2">
        <input
          value={nombre} maxLength={120} autoFocus disabled={creando} placeholder="Nombre" aria-label="Nombre del producto nuevo"
          onChange={(evento) => setNombre(evento.target.value)} onKeyDown={crearConEnter}
          className={`${claseCampoCompacto} w-full`}
        />
        {tamanos.length === 0
          ? campoPrecio('Precio', precio, setPrecio)
          : tamanos.map((tamano, indice) => campoPrecio(tamano, precios[indice], (valor) =>
            setPrecios((actuales) => actuales.map((anterior, i) => (i === indice ? valor : anterior)))))}
        <button type="button" onClick={() => void crear()} disabled={!valido || creando} className={claseBotonCrear}>
          {creando ? 'Creando…' : 'Crear'}
        </button>
      </div>
    </PanelCreacionRapida>
  )
}
