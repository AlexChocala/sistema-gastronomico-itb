'use client'

// Crear un extra de la categoría elegida sin salir del formulario de producto. Cerrado es
// la acción "Nuevo extra"; abierto pide nombre y precio. El extra queda guardado en la
// categoría (aparece en sus próximos productos) y tildado en este. Editarlo o
// desactivarlo sigue en Productos → Extras. Va dentro de un <form>: Enter crea el extra.

import { MAX_PRECIO } from '@/lib/productos/productos-validacion'
import { useState, type KeyboardEvent } from 'react'
import { Plus } from '@/components/icons'
import { claseBotonCrear, claseBotonTexto, claseCampoCompacto } from '@/components/ui/estilos-formulario'
import { PanelCreacionRapida } from '@/components/ui/PanelCreacionRapida'
import { crearExtra } from '@/lib/productos/extras-api'
import type { ExtraDisponible } from '@/lib/productos/extras-tipos'

interface CrearExtraRapidoProps {
  idCategoria: number
  nombreCategoria: string
  onCreado: (extra: ExtraDisponible) => void
  deshabilitado?: boolean
}

export function CrearExtraRapido({ idCategoria, nombreCategoria, onCreado, deshabilitado = false }: CrearExtraRapidoProps) {
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')

  // Precio vacío = sin cargo (0), igual que en la pantalla de Extras.
  const precioAdicional = precio === '' ? 0 : Number(precio)
  const valido = nombre.trim() !== '' && Number.isFinite(precioAdicional) && precioAdicional >= 0

  function cerrar() {
    setAbierto(false)
    setNombre('')
    setPrecio('')
    setError('')
  }

  async function crear() {
    if (!valido || creando) return
    setCreando(true)
    setError('')
    try {
      // idProductos vacío: el producto todavía no existe; queda asignado al guardarlo.
      const extra = await crearExtra({ idCategoria, nombre: nombre.trim(), precioAdicional, idProductos: [] })
      onCreado({ idExtra: extra.idExtra, idCategoria: extra.idCategoria, nombre: extra.nombre, precioAdicional: extra.precioAdicional })
      cerrar()
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo crear el extra.')
    } finally {
      setCreando(false)
    }
  }

  function crearConEnter(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key !== 'Enter') return
    evento.preventDefault()
    void crear()
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} disabled={deshabilitado} className={claseBotonTexto}>
        <Plus className="size-4" />
        Nuevo extra
      </button>
    )
  }

  return (
    <PanelCreacionRapida
      titulo="Nuevo extra"
      nota={`Queda disponible para todos los productos de ${nombreCategoria}. Precio vacío = sin cargo.`}
      onCancelar={cerrar}
      ocupado={creando}
      error={error}
    >
      <div className="flex flex-wrap gap-2">
        <input
          value={nombre}
          onChange={(evento) => setNombre(evento.target.value)}
          onKeyDown={crearConEnter}
          placeholder="Nombre (ej: Cheddar)"
          aria-label="Nombre del nuevo extra"
          maxLength={80}
          autoFocus
          disabled={creando}
          className={`${claseCampoCompacto} min-w-0 flex-1 basis-40`}
        />
        <div className="relative w-32">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">+$</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            max={MAX_PRECIO}
            step="0.01"
            value={precio}
            onChange={(evento) => setPrecio(evento.target.value)}
            onKeyDown={crearConEnter}
            placeholder="0"
            aria-label="Precio adicional del extra (vacío = sin cargo)"
            disabled={creando}
            className={`${claseCampoCompacto} w-full pl-9!`}
          />
        </div>
        <button type="button" onClick={() => void crear()} disabled={!valido || creando} className={claseBotonCrear}>
          {creando ? 'Creando…' : 'Crear'}
        </button>
      </div>
    </PanelCreacionRapida>
  )
}
