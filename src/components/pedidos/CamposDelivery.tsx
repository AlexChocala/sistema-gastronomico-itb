'use client'

// Datos de entrega de un delivery cargado por el personal: celular, dirección (con
// sugerencias de direcciones cercanas al local) e indicaciones opcionales. Lo usan Caja
// (alta) y Pedidos ("Cambiar a delivery"). Los errores son los de erroresDatosDelivery
// (los mismos mensajes que la API) y se muestran recién cuando se sale del campo, para
// no retar mientras se escribe.

import { useState } from 'react'
import { Pencil, Phone } from '@/components/icons'
import { CampoDireccionDelivery } from './CampoDireccionDelivery'
import {
  DIGITOS_TELEFONO, MAX_DIRECCION, MAX_REFERENCIAS, filtrarTelefonoEscrito, type CampoDelivery,
} from '@/lib/pedidos/pedidos-validacion'

export type ValoresDelivery = { telefono: string; direccion: string; idLocalidad: string; referencias: string }

export const VALORES_DELIVERY_VACIOS: ValoresDelivery = { telefono: '', direccion: '', idLocalidad: '', referencias: '' }

const claseCampo =
  'w-full rounded-2xl border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent aria-invalid:border-danger'

export function CamposDelivery({
  id,
  valores,
  errores,
  onCambiar,
  onElegirDireccion,
  zonaElegida,
  onElegirZona,
}: {
  zonaElegida?: string | null
  onElegirZona?: (clave: string) => void
  // Prefijo para los ids de los campos (puede haber varios formularios en la página).
  id: string
  valores: ValoresDelivery
  errores: Partial<Record<CampoDelivery, string>>
  onCambiar: (campo: keyof ValoresDelivery, valor: string) => void
  // Al elegir una dirección de la lista: se usa para calcular el envío en el momento.
  onElegirDireccion: (direccion: string, ubicacion: string | null) => void
}) {
  const [tocados, setTocados] = useState<Partial<Record<CampoDelivery, boolean>>>({})
  const tocar = (campo: CampoDelivery) => setTocados((previos) => ({ ...previos, [campo]: true }))
  const error = (campo: CampoDelivery) => (tocados[campo] ? errores[campo] : undefined)

  function mensaje(campo: CampoDelivery) {
    const texto = error(campo)
    return texto ? <span id={`${id}-${campo}-error`} className="text-xs text-danger">{texto}</span> : null
  }

  const atributos = (campo: CampoDelivery) => ({
    id: `${id}-${campo}`,
    onBlur: () => tocar(campo),
    'aria-invalid': error(campo) ? true : undefined,
    'aria-describedby': error(campo) ? `${id}-${campo}-error` : undefined,
    className: claseCampo,
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-telefono`} className="text-sm">Celular</label>
        <div className="relative">
        <Phone aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-accent" />
        <input
          {...atributos('telefono')}
          className={`${claseCampo} pl-11`}
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ej: 1123493023"
          maxLength={DIGITOS_TELEFONO}
          value={valores.telefono}
          onChange={(e) => onCambiar('telefono', filtrarTelefonoEscrito(e.target.value))}
        />
        </div>
        {mensaje('telefono')}
      </div>

      <div onBlur={() => tocar('direccion')}>
        <CampoDireccionDelivery
          id={`${id}-direccion`}
          valor={valores.direccion}
          error={error('direccion')}
          maxLength={MAX_DIRECCION}
          onCambiar={(texto) => onCambiar('direccion', texto)}
          onElegir={onElegirDireccion}
          zonaElegida={zonaElegida}
          onElegirZona={onElegirZona}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-referencias`} className="text-sm">Indicaciones para el repartidor (opcional)</label>
        <div className="relative">
        <Pencil aria-hidden className="pointer-events-none absolute top-3.5 left-4 size-4 text-accent" />
        <textarea
          {...atributos('referencias')}
          rows={2}
          placeholder="Ej: casa de 2 pisos, puerta blanca y ventanas verdes"
          maxLength={MAX_REFERENCIAS}
          value={valores.referencias}
          onChange={(e) => onCambiar('referencias', e.target.value)}
          className={`${claseCampo} resize-none pl-11`}
        />
        </div>
        {mensaje('referencias')}
      </div>
    </div>
  )
}
