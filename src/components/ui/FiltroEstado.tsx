// Activos o inactivos. Se cambia poco: desplegable en vez de una fila de botones.

import { Power } from '@/components/icons'
import { Desplegable } from '@/components/ui/Desplegable'

export type Estado = 'activos' | 'inactivos'

export function opcionesEstado(activos = 'Solo activos', inactivos = 'Solo inactivos') {
  return [
    { valor: 'activos' as Estado, texto: activos },
    { valor: 'inactivos' as Estado, texto: inactivos },
  ]
}

export function FiltroEstado({ valor, onElegir, opciones = opcionesEstado() }: {
  valor: Estado
  onElegir: (estado: Estado) => void
  opciones?: ReturnType<typeof opcionesEstado>
}) {
  return (
    <div className="w-full sm:w-52">
      <Desplegable etiqueta="Estado" icono={Power} opciones={opciones} valor={valor} onElegir={onElegir} textoVacio="Seleccionar estado" />
    </div>
  )
}
