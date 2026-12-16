// Vistas previas de lo que ve el cliente. Las usan el asistente inicial y Configuración:
// un cambio de diseño acá se ve en las dos pantallas.

import { ChipsEntrega, iniciales } from '@/components/carta/compartidos/IdentidadNegocio'
import type { ValoresSucursal } from '@/components/sucursal/CamposSucursal'
import {
  ChevronRight, Clock, Copy, IconoFacebook, IconoInstagram, IconoTikTok, IconoWhatsapp, MapPin, Store,
} from '@/components/icons'
import { MAX_TITULAR_TRANSFERENCIA, formatearCuit, type RedSocial } from '@/lib/negocio/negocio-validacion'

export const REDES_FORM: { red: RedSocial; etiqueta: string; Icono: typeof IconoInstagram; ejemplo: string }[] = [
  { red: 'instagram', etiqueta: 'Instagram', Icono: IconoInstagram, ejemplo: 'instagram.com/tu_local' },
  { red: 'tiktok', etiqueta: 'TikTok', Icono: IconoTikTok, ejemplo: 'tiktok.com/@tu_local' },
  { red: 'facebook', etiqueta: 'Facebook', Icono: IconoFacebook, ejemplo: 'facebook.com/tu_local' },
]

export interface ValoresNegocio {
  nombre: string
  descripcion: string
  instagram: string
  tiktok: string
  facebook: string
}

export interface ValoresCobro {
  transferencia: boolean
  titular: string
  alias: string
  cuit: string
}

export const CAMPOS_TRANSFERENCIA = [
  { campo: 'alias', etiqueta: 'Alias', ejemplo: 'mi.alias.mp', max: 20 },
  { campo: 'titular', etiqueta: 'Titular', ejemplo: 'Nombre y apellido', max: MAX_TITULAR_TRANSFERENCIA },
  { campo: 'cuit', etiqueta: 'CUIT / CUIL', ejemplo: '20123456789', max: 11 },
] as const

// Solo lectura: copia cómo se ve la página pública y se completa con lo que se va escribiendo.
export function VistaPrevia({ valores, logoUrl, local, conEntrega }: {
  valores: ValoresNegocio
  logoUrl: string | null
  local?: ValoresSucursal
  // Las formas de entrega aparecen recién en el paso donde se eligen.
  conEntrega: boolean
}) {
  const nombre = valores.nombre.trim()
  const redes = REDES_FORM.filter(({ red }) => valores[red].trim())
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div>
        <p className="text-sm font-medium">Vista previa de tu página</p>
        <p className="text-xs text-muted">Tus clientes eligen el local y ven la carta.</p>
      </div>
      <div role="img" aria-label="Vista previa de tu página" className="flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl bg-bg px-3 py-6 text-center [@media(max-height:760px)]:py-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="size-16 rounded-full bg-surface object-cover shadow-sm ring-4 ring-accent-soft [@media(max-height:760px)]:size-12" />
        ) : (
          <div className="flex size-16 items-center justify-center rounded-full bg-brand text-xl font-bold text-on-brand shadow-sm ring-4 ring-accent-soft [@media(max-height:760px)]:size-12">
            {nombre ? iniciales(nombre) : <Store className="size-6" aria-hidden="true" />}
          </div>
        )}
        <p className={`mt-2 text-lg font-semibold [@media(max-height:760px)]:mt-1 ${nombre ? '' : 'text-muted'}`}>{nombre || 'Tu restaurante'}</p>
        {valores.descripcion.trim() && <p className="text-sm text-muted">{valores.descripcion.trim()}</p>}
        {redes.length > 0 && (
          <div className="mt-3 flex items-center gap-2 [@media(max-height:760px)]:mt-1">
            {redes.map(({ red, Icono }) => (
              <span key={red} className="flex size-10 items-center justify-center rounded-full bg-brand text-on-brand [@media(max-height:760px)]:size-8">
                <Icono className="size-5" />
              </span>
            ))}
          </div>
        )}
        {local && (
          <div className="mt-5 flex w-full max-w-md flex-col gap-2 [@media(max-height:760px)]:mt-2">
            <p className="section-label">Nuestro local</p>
            {/* Misma forma que la tarjeta de la portada pública (app/page.tsx), sin ser clickeable. */}
            <div className="flex items-stretch gap-2 rounded-3xl bg-surface p-2 text-left shadow-sm">
              <div className="flex min-w-0 flex-1 items-center gap-3 p-1.5 [@media(max-height:760px)]:p-1">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent [@media(max-height:760px)]:size-9">
                  <MapPin className="size-5" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 [@media(max-height:760px)]:gap-1">
                  <span className={`truncate leading-tight font-semibold ${local.nombre.trim() ? '' : 'text-muted'}`}>{local.nombre.trim() || 'Tu local'}</span>
                  <span className="truncate text-xs text-muted">{local.direccion.trim() || 'Dirección'}</span>
                  {local.horario && (
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                      {local.horario}
                    </span>
                  )}
                  {conEntrega && <ChipsEntrega ofreceRetiro={local.ofreceRetiro} ofreceDelivery={local.ofreceDelivery} />}
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
              </div>
              {local.whatsapp.trim() && (
                <span className="flex w-12 shrink-0 items-center justify-center self-center rounded-2xl bg-bg py-3 text-success">
                  <IconoWhatsapp className="size-6" />
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// Solo lectura: copia lo que ve el cliente al pagar y se completa con lo que se va escribiendo.
export function VistaPreviaPago({ cobro }: { cobro: ValoresCobro }) {
  const claseForma = 'flex items-center gap-2 rounded-2xl border-2 bg-surface px-3 py-2.5 text-sm [@media(max-height:760px)]:py-1.5'
  const elegida = (
    <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border-2 border-accent">
      <span className="size-2 rounded-full bg-brand" />
    </span>
  )
  const libre = <span aria-hidden="true" className="size-4 rounded-full border-2 border-border" />
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div>
        <p className="text-sm font-medium">Vista previa del pago</p>
        <p className="text-xs text-muted">Así pagan tus clientes.</p>
      </div>
      <div role="img" aria-label="Vista previa del pago" className="flex flex-1 flex-col justify-center rounded-2xl bg-bg px-3 py-4 [@media(max-height:760px)]:py-2">
        {/* Al ancho real del pago en el celular del cliente, no estirado. */}
        <div className="mx-auto flex w-full max-w-md flex-col gap-2">
        <div className={`${claseForma} ${cobro.transferencia ? 'border-transparent' : 'border-accent'}`}>
          {cobro.transferencia ? libre : elegida}
          Efectivo
        </div>
        {cobro.transferencia && (
          <>
            <div className={`${claseForma} border-accent`}>
              {elegida}
              Transferencia
            </div>
            <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-surface px-4 py-1 shadow-sm">
              {CAMPOS_TRANSFERENCIA.map(({ campo, etiqueta, ejemplo }) => {
                const cargado = cobro[campo].trim()
                // Con los 11 dígitos, el CUIT se ve con guiones, como en el menú.
                const valor = campo === 'cuit' && cargado.length === 11 ? formatearCuit(cargado) : cargado
                return (
                  <div key={campo} className="flex items-center justify-between gap-3 py-2 [@media(max-height:760px)]:py-1">
                    <div className="flex min-w-0 flex-col">
                      <span className="text-xs text-muted">{etiqueta}</span>
                      <span className={`truncate text-sm font-semibold ${valor ? '' : 'text-muted'}`}>{valor || (campo === 'cuit' ? formatearCuit(ejemplo) : ejemplo)}</span>
                    </div>
                    {campo === 'alias' && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-accent">
                        <Copy className="size-4" aria-hidden="true" />
                        Copiar
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  )
}
