'use client'

// Qué incluye un combo: una tarjeta corta por parte, con lo que lleva. "Elegir" abre su
// lista en la misma ventana (ElegirParte), así no hay que recorrer toda la carta.

import { Plus, Trash2 } from '@/components/icons'
import { IconoCategoria, iconoDeCategoria } from '@/components/icons/IconoCategoria'
import { Desplegable } from '@/components/ui/Desplegable'
import { claseBotonIcono } from '@/components/ui/estilos-formulario'
import { parteDe, resumenParte, type FilaParte, type ProductoParaCombo } from '@/lib/combos/combos-formulario'
import { MAX_GRUPOS_COMBO } from '@/lib/combos/combos-reglas'

export function CampoCombo({ partes, categorias, productos, onCambiar, onAbrir, deshabilitado }: {
  partes: FilaParte[]
  categorias: { idCategoria: number; nombre: string }[]
  productos: ProductoParaCombo[]
  onCambiar: (partes: FilaParte[]) => void
  onAbrir: (parte: FilaParte) => void
  deshabilitado: boolean
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2" disabled={deshabilitado}>
      <legend className="mb-2 text-sm">Qué incluye</legend>

      {partes.map((parte) => {
        const resumen = resumenParte(parte, productos)
        const vacia = resumen === 'Sin elegir'
        return (
          <div key={parte.id} id={`parte-${parte.id}`} className="flex items-center gap-1 rounded-3xl border border-border pr-2">
            <button type="button" onClick={() => onAbrir(parte)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-3xl p-3 text-left">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <IconoCategoria categoria={categorias.find((c) => c.idCategoria === parte.origen)?.nombre ?? ''} className="size-5" strokeWidth={1.5} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium">{parte.nombre}</span>
                <span className="truncate text-xs text-muted">{resumen}</span>
              </span>
              <span className="shrink-0 text-sm text-accent">{vacia ? 'Elegir' : 'Cambiar'}</span>
            </button>
            <button type="button" aria-label={`Quitar ${parte.nombre}`} title="Quitar del combo"
              onClick={() => onCambiar(partes.filter((p) => p.id !== parte.id))}
              className={`${claseBotonIcono} shrink-0 text-muted hover:bg-danger/10 hover:text-danger`}>
              <Trash2 className="size-4" />
            </button>
          </div>
        )
      })}

      {partes.length < MAX_GRUPOS_COMBO && (
        <Desplegable
          etiqueta="Agregar algo más al combo"
          icono={Plus}
          opciones={categorias.map((categoria) => ({
            valor: categoria.idCategoria, texto: categoria.nombre, icono: iconoDeCategoria(categoria.nombre),
          }))}
          valor={null}
          onElegir={(idCategoria) => {
            const categoria = categorias.find((c) => c.idCategoria === idCategoria)
            if (!categoria) return
            const parte = parteDe(categoria, partes)
            onCambiar([...partes, parte])
            onAbrir(parte)
          }}
          textoVacio="Agregar algo más"
          deshabilitado={deshabilitado}
        />
      )}
    </fieldset>
  )
}
