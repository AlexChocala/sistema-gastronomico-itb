'use client'

// Crear una categoría sin salir del formulario de producto. Se abre desde "Nueva
// categoría" en el desplegable: pide el nombre y ofrece las sugeridas, que ya traen sus
// variaciones (Pizzas → Entera / Media). Mientras está abierta el formulario bloquea el
// resto: recién al crearla queda elegida y aparecen sus variaciones.
// Editar, ordenar o desactivar sigue en la pantalla Categorías.
// Va dentro de un <form>: Enter crea la categoría, no el producto.

import { useState } from 'react'
import { claseBotonCrear, claseCampoCompacto } from '@/components/ui/estilos-formulario'
import { PanelCreacionRapida } from '@/components/ui/PanelCreacionRapida'
import { crearCategoriaAlFinal, type CategoriaCreada } from '@/lib/productos/categorias-api'
import { CATEGORIAS_SUGERIDAS } from '@/lib/productos/sugerencias-categorias'

interface CrearCategoriaRapidaProps {
  // Las que ya existen: no se ofrecen otra vez como sugeridas.
  nombresExistentes: string[]
  onCreada: (categoria: CategoriaCreada) => void
  // Sin onCancelar es obligatoria: todavía no hay ninguna categoría para elegir.
  onCancelar?: () => void
}

export function CrearCategoriaRapida({ nombresExistentes, onCreada, onCancelar }: CrearCategoriaRapidaProps) {
  const [nombre, setNombre] = useState('')
  const [creando, setCreando] = useState(false)
  const [error, setError] = useState('')

  const existentes = nombresExistentes.map((existente) => existente.toLowerCase())
  const sugeridas = CATEGORIAS_SUGERIDAS.filter((sugerida) => !existentes.includes(sugerida.nombre.toLowerCase()))
  // Si el nombre coincide con una sugerida, se crea con sus variaciones.
  const sugeridaElegida = sugeridas.find((sugerida) => sugerida.nombre.toLowerCase() === nombre.trim().toLowerCase())

  async function crear() {
    if (!nombre.trim() || creando) return
    setCreando(true)
    setError('')
    try {
      const categoria = await crearCategoriaAlFinal(nombre, sugeridaElegida?.nombresVariaciones ?? [])
      setNombre('')
      onCreada(categoria)
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo crear la categoría.')
    } finally {
      setCreando(false)
    }
  }

  return (
    <PanelCreacionRapida
      titulo={onCancelar ? 'Nueva categoría' : 'Primero creá una categoría'}
      nota="Después podés editarla en Categorías."
      onCancelar={onCancelar}
      ocupado={creando}
      error={error}
    >
      <div className="flex gap-2">
        <input
          value={nombre}
          onChange={(evento) => setNombre(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key !== 'Enter') return
            evento.preventDefault()
            void crear()
          }}
          placeholder="Nombre de la categoría"
          aria-label="Nombre de la nueva categoría"
          maxLength={80}
          autoFocus
          disabled={creando}
          className={`${claseCampoCompacto} min-w-0 flex-1`}
        />
        <button type="button" onClick={() => void crear()} disabled={!nombre.trim() || creando} className={claseBotonCrear}>
          {creando ? 'Creando…' : 'Crear'}
        </button>
      </div>

      {sugeridas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Sugeridas:</span>
          {sugeridas.map((sugerida) => (
            <button key={sugerida.nombre} type="button" onClick={() => setNombre(sugerida.nombre)} disabled={creando}
              aria-pressed={sugeridaElegida?.nombre === sugerida.nombre}
              className="cursor-pointer rounded-full bg-surface px-2.5 py-1 text-xs transition-colors hover:text-accent aria-pressed:bg-accent-soft aria-pressed:text-text">
              {sugerida.nombre}
            </button>
          ))}
        </div>
      )}

      {sugeridaElegida && sugeridaElegida.nombresVariaciones.length > 0 && (
        <p className="text-xs text-muted">Viene con las variaciones {sugeridaElegida.nombresVariaciones.join(' · ')}.</p>
      )}
    </PanelCreacionRapida>
  )
}
