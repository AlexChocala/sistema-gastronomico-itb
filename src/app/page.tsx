// Home pública: identidad del negocio y sus locales. Es siempre la portada, tenga una
// sucursal o varias (el QR de cada local apunta directo a su menú, /{slug}).
//   Sin negocio configurado → aviso neutro.
//   Sin sucursales activas  → aviso amable.
//   Con sucursales          → tarjetas (una sola: "Nuestro local").
// No requiere sesión: "/" no está en el matcher de src/proxy.ts.

import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { ChevronRight, Clock, IconoWhatsapp, MapPin, UtensilsCrossed } from '@/components/icons'
import { Card } from '@/components/ui/Card'
import { EstadoApertura } from '@/components/ui/EstadoPunto'
import { AvatarNegocio, ChipsEntrega, RedesNegocio } from '@/components/carta/compartidos/IdentidadNegocio'
import { obtenerNegocioPublico } from '@/lib/negocio/negocio'
import { listarSucursalesPublicas, type SucursalPublica } from '@/lib/sucursales/sucursales-publicas'
import { linkWhatsapp } from '@/lib/sucursales/sucursales-validacion'
import { BotonTema } from '@/components/tema/BotonTema'
import { LogoTipoMise } from '@/components/ui/LogoTipoMise'

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  const negocio = await obtenerNegocioPublico()
  return {
    title: negocio ? `${negocio.nombre} · Pedí online` : 'Menú online',
    description: negocio?.descripcion ?? undefined,
  }
}

export default async function Home() {
  // Los datos cambian desde el panel: la página se arma en cada visita, no en el build.
  await connection()
  const negocio = await obtenerNegocioPublico()

  if (!negocio) {
    return (
      <div className="flex flex-1 items-center justify-center bg-bg px-4 py-12 text-text">
        <Card className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface-muted text-muted">
            <UtensilsCrossed className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-semibold">Estamos preparando nuestro menú</h1>
          <p className="text-sm text-muted">Volvé a pasar en un ratito.</p>
        </Card>
      </div>
    )
  }

  const sucursales = await listarSucursalesPublicas()

  return (
    <div className="flex flex-1 justify-center bg-bg px-4 py-8 text-text">
      <main className="relative flex w-full max-w-md flex-col items-center gap-6 pt-12">
        {/* En la esquina, sin renglón propio: el aire de arriba se maneja con el pt. */}
        <div className="absolute -top-4 right-0"><BotonTema /></div>
        <AvatarNegocio nombre={negocio.nombre} logoUrl={negocio.logoUrl} />

        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="page-title">{negocio.nombre}</h1>
          {negocio.descripcion && <p className="text-sm text-muted">{negocio.descripcion}</p>}
        </div>

        <RedesNegocio negocio={negocio} />

        <section aria-labelledby="titulo-sucursales" className="mt-4 flex w-full flex-col gap-3">
          {sucursales.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-3xl bg-surface p-6 text-center shadow-sm">
              <h2 id="titulo-sucursales" className="font-semibold">Por ahora no estamos tomando pedidos online</h2>
              <p className="text-sm text-muted">Seguinos en nuestras redes para enterarte cuándo volvemos.</p>
            </div>
          ) : (
            <>
              <h2 id="titulo-sucursales" className="section-label text-center">
                {sucursales.length === 1 ? 'Nuestro local' : 'Elegí tu local más cercano'}
              </h2>
              <ul className="flex flex-col gap-3">
                {sucursales.map((sucursal) => (
                  <li key={sucursal.idSucursal}>
                    <TarjetaSucursal sucursal={sucursal} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        {/* Firma del sistema: al pie, para que la portada siga siendo del restaurante. */}
        <footer className="mt-auto flex flex-col items-center gap-2 pt-6 text-center text-xs text-muted">
          <p className="flex items-end gap-1.5 leading-none">
            Hecho con
            <Link href="/acceso" title="Ingresar al sistema"
              className="rounded-sm transition-opacity hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
              <LogoTipoMise className="h-4 w-auto" />
            </Link>
          </p>
          <p>Gestión de pedidos y demanda para restaurantes</p>
        </footer>
      </main>
    </div>
  )
}

// En celular los días van arriba y las horas abajo, para que el renglón no se corte en
// cualquier lado. Desde `sm` entra todo junto. Cada tramo ("Lun a Vie de …") va aparte.
function Horario({ texto }: { texto: string }) {
  return (
    <span className="flex items-start gap-1">
      <Clock className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="flex min-w-0 flex-col gap-0.5">
        {texto.split(' · ').map((tramo) => {
          const [dias, horas] = tramo.split(' de ')
          return (
            <span key={tramo}>
              <span className="block sm:inline">{dias}</span>
              <span className="hidden sm:inline"> de </span>
              {/* Turno partido: en celular, un turno por renglón. */}
              {horas?.split(' y ').map((turno, indice) => (
                <span key={turno} className="block sm:inline">
                  {indice > 0 && <span className="hidden sm:inline"> y </span>}
                  {turno}
                </span>
              ))}
            </span>
          )
        })}
      </span>
    </span>
  )
}

// El link a la sucursal y el botón de WhatsApp son hermanos (no uno dentro del otro): un
// elemento interactivo no puede ir dentro de otro.
function TarjetaSucursal({ sucursal }: { sucursal: SucursalPublica }) {
  return (
    <div className="flex items-stretch gap-2 rounded-3xl bg-surface p-2 shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={`/${sucursal.slug}`}
        className="group flex min-w-0 flex-1 items-center gap-4 rounded-2xl p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <MapPin className="size-5" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-col gap-0.5">
            <span className="leading-tight font-semibold">{sucursal.nombre}</span>
            <EstadoApertura horario={sucursal.horario} abierto={sucursal.aceptaPedidos} />
          </span>
          <span className="flex flex-col gap-0.5 text-xs text-muted">
            <span className="truncate">{sucursal.direccion}</span>
            {sucursal.horario && <Horario texto={sucursal.horario} />}
          </span>
          <ChipsEntrega ofreceRetiro={sucursal.ofreceRetiro} ofreceDelivery={sucursal.ofreceDelivery} />
        </span>
        <ChevronRight
          className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent motion-reduce:transition-none"
          aria-hidden="true"
        />
      </Link>
      {sucursal.whatsapp && (
        <a
          href={linkWhatsapp(sucursal.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Escribirle por WhatsApp a ${sucursal.nombre}`}
          className="flex w-12 shrink-0 items-center justify-center self-center rounded-2xl bg-bg py-3 text-success transition-colors hover:bg-success hover:text-on-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-success"
        >
          <IconoWhatsapp className="size-6" />
        </a>
      )}
    </div>
  )
}
