'use client'

// Datos de entrega de un delivery en Caja. En el panel queda solo el resumen (o el botón para
// cargarlos) y el formulario se abre en una ventana, para que no tape los productos.

import { useState } from 'react'
import { MapPin, Pencil } from '@/components/icons'
import { CamposDelivery, type ValoresDelivery } from '@/components/pedidos/CamposDelivery'
import { CotizadorDelivery, type useCotizacionDelivery } from '@/components/pedidos/CotizadorDelivery'
import { DatosEntrega } from '@/components/pedidos/DatosEntrega'
import { claseBotonSecundario } from '@/components/ui/estilos-formulario'
import { Modal } from '@/components/ui/Modal'
import type { CampoDelivery } from '@/lib/pedidos/pedidos-validacion'

export function EntregaCaja({ valores, errores, cotizador, onCambiar, zona, onElegirZona }: {
  // La localidad la guarda la pantalla: así sobrevive al pasar a retiro y volver.
  zona: string | null
  onElegirZona: (clave: string) => void
  valores: ValoresDelivery
  errores: Partial<Record<CampoDelivery, string>>
  cotizador: ReturnType<typeof useCotizacionDelivery>
  onCambiar: (campo: keyof ValoresDelivery, valor: string) => void
}) {
  const [abierta, setAbierta] = useState(false)
  const hayDatos = Boolean(valores.direccion || valores.telefono)
  const completa = Object.keys(errores).length === 0 && cotizador.cotizacion !== null

  return (
    <div className="flex flex-col gap-2">
      {hayDatos && (
        <DatosEntrega pedido={{ direccion: valores.direccion || null, localidad: null, referencias: valores.referencias || null, telefono: valores.telefono || null }} />
      )}
      {hayDatos && !completa && <p className="text-xs text-danger">Faltan datos de la entrega.</p>}
      <button type="button" onClick={() => setAbierta(true)} className={claseBotonSecundario}>
        {hayDatos ? <Pencil className="size-4" /> : <MapPin className="size-4" />}
        {hayDatos ? 'Editar entrega' : 'Cargar datos de entrega'}
      </button>

      {abierta && (
        <Modal titulo="Datos de entrega" subtitulo="A dónde va y cómo avisarle." onCerrar={() => setAbierta(false)} ocupado={false} guardarDeshabilitado={!completa}>
          <CamposDelivery
            id="caja-delivery"
            valores={valores}
            errores={errores}
            onCambiar={onCambiar}
            onElegirDireccion={(direccion, ubicacion) => void cotizador.calcular(direccion, ubicacion)}
            zonaElegida={zona}
            onElegirZona={onElegirZona}
          />
          <CotizadorDelivery cotizador={cotizador} disabled={!valores.direccion.trim()} />
          {!completa && <p className="text-center text-xs text-muted">Para continuar completá celular, localidad y dirección.</p>}
        </Modal>
      )}
    </div>
  )
}
