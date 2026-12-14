// Datos de entrega de un delivery, en lista: celular (con link para escribirle por
// WhatsApp), localidad, dirección e indicaciones. Son datos personales: este componente se usa solo en pantallas del
// personal (Pedidos y la confirmación de Caja), nunca en Pedidos Mostrador.

import { House, MapPin, Phone } from '@/components/icons'
import { linkWhatsapp } from '@/lib/sucursales/sucursales-validacion'
import type { PedidoPantalla } from '@/lib/pedidos/pedidos-pantallas'

// 1123493023 → 11 2349-3023 (solo para leerlo; el link usa los dígitos).
export function formatearCelular(digitos: string) {
  return digitos.length === 10 ? `${digitos.slice(0, 2)} ${digitos.slice(2, 6)}-${digitos.slice(6)}` : digitos
}

// Las direcciones suelen traer todo junto ("Calle 750, Localidad, Provincia"): se separa la
// calle de la localidad. La provincia no se muestra.
export function separarDireccion(direccion: string | null, localidad: string | null) {
  const partes = (direccion ?? '').split(',').map((parte) => parte.trim()).filter(Boolean)
  const zona = localidad ?? (partes.length >= 3 ? partes[partes.length - 2] : null)
  const corte = zona ? partes.findIndex((parte) => parte.toLowerCase() === zona.toLowerCase()) : -1
  return { calle: (corte > 0 ? partes.slice(0, corte) : partes).join(', '), zona }
}

export function DatosEntrega({
  pedido,
  className = '',
  telefonoAparte = false,
}: {
  pedido: Pick<PedidoPantalla, 'direccion' | 'localidad' | 'referencias' | 'telefono'>
  className?: string
  // En celular el teléfono se muestra afuera, como botón "WhatsApp".
  telefonoAparte?: boolean
}) {
  const { direccion, localidad, referencias, telefono } = pedido
  if (!direccion && !telefono) return null
  const { calle, zona } = separarDireccion(direccion, localidad)

  return (
    <div className={`flex w-full flex-col gap-1.5 rounded-2xl bg-bg p-3 text-left text-sm ${telefonoAparte && !direccion ? 'max-sm:hidden' : ''} ${className}`}>
      {telefono && (
        <a
          href={linkWhatsapp(telefono)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Escribir por WhatsApp al ${formatearCelular(telefono)}`}
          className={`flex w-fit items-center gap-2 text-accent underline-offset-2 hover:underline ${telefonoAparte ? 'max-sm:hidden' : ''}`}
        >
          <Phone className="size-4 shrink-0" />
          {formatearCelular(telefono)}
        </a>
      )}
      {zona && (
        <p className="flex gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
          <span className="min-w-0">{zona}</span>
        </p>
      )}
      {calle && (
        <p className="flex gap-2">
          <House className="mt-0.5 size-4 shrink-0 text-muted" />
          <span className="min-w-0 break-words">{calle}</span>
        </p>
      )}
      {referencias && <p className="pl-6 text-xs text-muted">{referencias}</p>}
    </div>
  )
}
