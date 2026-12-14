'use client'

// Disponibilidad de un extra en la sucursal activa, dentro de su tarjeta: un interruptor
// para todo el local y, si hace falta, una ventana para elegir producto por producto. La
// ventana evita que la tarjeta crezca y desarme la grilla. Solo cambia esa sucursal.

import { useCallback, useState, type ReactNode } from 'react'
import { ListChecks } from 'lucide-react'
import { claseBotonIcono } from '@/components/ui/estilos-formulario'
import { Interruptor } from '@/components/ui/Interruptor'
import { Modal } from '@/components/ui/Modal'
import type { ExtraAgotado } from '@/lib/productos/extras-sucursal'

export function ExtraEnSucursal({ idExtra, nombre, sucursal, productos, agotados, onMarcar, resumen, acciones }: {
  idExtra: number
  nombre: string
  sucursal: string
  // Productos de esta sucursal que admiten el extra.
  productos: { idProducto: number; nombre: string }[]
  agotados: ExtraAgotado[]
  onMarcar: (marca: ExtraAgotado & { agotado: boolean }) => Promise<void>
  // En cuántos productos está el extra; se reemplaza si en alguno falta.
  resumen: ReactNode
  // Controles del administrador, que van en el mismo pie.
  acciones?: ReactNode
}) {
  const [verProductos, setVerProductos] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const cerrar = useCallback(() => setVerProductos(false), [])
  const propios = agotados.filter((agotado) => agotado.idExtra === idExtra)
  const agotadoEnTodo = propios.some((agotado) => agotado.idProducto === null)
  const falta = (idProducto: number) => propios.some((agotado) => agotado.idProducto === idProducto)
  const sinEl = productos.filter((producto) => falta(producto.idProducto)).length

  async function marcar(idProducto: number | null, hay: boolean) {
    setGuardando(true)
    try {
      await onMarcar({ idExtra, idProducto, agotado: !hay })
    } finally {
      setGuardando(false)
    }
  }

  const porProducto = !agotadoEnTodo && productos.length > 0 && (
    <button type="button" aria-haspopup="dialog" aria-label={`Elegir en qué productos hay ${nombre}`} title="Elegir por producto"
      onClick={() => setVerProductos(true)} className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}>
      <ListChecks className="size-4" />
    </button>
  )

  // Devuelve dos renglones (dato y pie) para que se alineen con los de las otras tarjetas.
  return (
    <>
      <p className={`self-start text-sm ${!agotadoEnTodo && sinEl > 0 ? 'font-semibold text-warning' : 'text-muted'}`}>
        {!agotadoEnTodo && sinEl > 0 ? `Agotado en ${sinEl} ${sinEl === 1 ? 'producto' : 'productos'}` : resumen}
      </p>

      <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-base sm:text-sm">
        <label className="flex min-h-12 cursor-pointer items-center gap-3 sm:min-h-9 sm:gap-2">
          <Interruptor
            activo={!agotadoEnTodo} deshabilitado={guardando} etiqueta={`${nombre} disponible en ${sucursal}`}
            onCambiar={(hay) => void marcar(null, hay)}
          />
          <span className={agotadoEnTodo ? 'font-semibold text-danger' : ''}>{agotadoEnTodo ? 'Agotado' : 'Disponible'}</span>
        </label>
        {acciones
          ? <div className="flex w-full justify-center gap-2">{porProducto}{acciones}</div>
          : porProducto}
      </div>

      {verProductos && (
        <Modal titulo={nombre} subtitulo={`En qué productos hay, en ${sucursal}`} onCerrar={cerrar} ocupado={guardando}>
          <ul className="divide-y divide-border/60">
            {productos.map((producto) => (
              <li key={producto.idProducto} className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm">
                <span className="min-w-0 break-words">{producto.nombre}</span>
                <Interruptor
                  activo={!falta(producto.idProducto)} deshabilitado={guardando} etiqueta={`${nombre} en ${producto.nombre}`}
                  onCambiar={(hay) => void marcar(producto.idProducto, hay)}
                />
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}
