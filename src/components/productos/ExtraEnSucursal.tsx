'use client'

// Disponibilidad de un extra en la sucursal activa, dentro de su tarjeta: un interruptor
// para todo el local y, si hace falta, una ventana para elegir producto por producto. La
// ventana evita que la tarjeta crezca y desarme la grilla. Solo cambia esa sucursal.

import { useCallback, useState } from 'react'
import { claseBotonTexto } from '@/components/ui/estilos-formulario'
import { Interruptor } from '@/components/ui/Interruptor'
import { Modal } from '@/components/ui/Modal'
import type { ExtraAgotado } from '@/lib/productos/extras-sucursal'

export function ExtraEnSucursal({ idExtra, nombre, sucursal, productos, agotados, onMarcar }: {
  idExtra: number
  nombre: string
  sucursal: string
  // Productos de esta sucursal que admiten el extra.
  productos: { idProducto: number; nombre: string }[]
  agotados: ExtraAgotado[]
  onMarcar: (marca: ExtraAgotado & { agotado: boolean }) => Promise<void>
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

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className={agotadoEnTodo ? 'font-semibold text-danger' : ''}>{agotadoEnTodo ? 'Agotado' : 'Disponible'}</span>
        <Interruptor
          activo={!agotadoEnTodo} deshabilitado={guardando} etiqueta={`${nombre} disponible en ${sucursal}`}
          onCambiar={(hay) => void marcar(null, hay)}
        />
      </div>

      {!agotadoEnTodo && productos.length > 0 && (
        <button type="button" aria-haspopup="dialog" onClick={() => setVerProductos(true)} className={claseBotonTexto}>
          {sinEl === 0 ? 'Elegir por producto' : `Agotado en ${sinEl} ${sinEl === 1 ? 'producto' : 'productos'}`}
        </button>
      )}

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
    </div>
  )
}
