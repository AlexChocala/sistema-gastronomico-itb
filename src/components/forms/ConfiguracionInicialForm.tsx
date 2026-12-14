'use client'

// Asistente de configuración inicial (primer ingreso de un admin). Contenedor: guarda
// el estado de todos los pasos y hace el envío único a /api/configuracion-inicial, que
// guarda todo junto o nada. Los chequeos de cada paso usan las mismas funciones de
// validación que la API, solo para avisar antes; la que decide es la API.
//
// Pasos: tamaño del equipo (modo), datos del negocio (con logo y redes), primer local,
// entrega y cobro. Cada paso tiene que entrar en una pantalla de PC sin scroll. Si ya hay
// sucursales activas cargadas, se saltean el local, la entrega y el cobro. Las demás
// sucursales se cargan después, desde Sucursales. El logo se sube después de crear el negocio
// (el servidor lo necesita).

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AvisoError } from '@/components/acceso/ElementosAcceso'
import {
  CamposSucursal,
  localidadNuevaVacia,
  valoresSucursalVacios,
  type LocalidadOpcion,
  type ValoresLocalidadNueva,
  type ValoresSucursal,
} from '@/components/sucursal/CamposSucursal'
import { zonasParaEnviar } from '@/components/sucursal/ZonasDelivery'
import { ChipsEntrega, iniciales } from '@/components/carta/compartidos/IdentidadNegocio'
import { TarjetasModo } from '@/components/configuracion/TarjetasModo'
import {
  ArrowLeft, ArrowRight, Banknote, Check, ChevronRight, Copy, IconoFacebook, IconoInstagram, IconoTikTok, ImagePlus, Landmark,
  IconoWhatsapp, Link as IconoLink, MapPin, Store,
} from '@/components/icons'
import { TEXTO_FORMATOS_IMAGEN, TIPOS_IMAGEN, subirImagen, validarImagen } from '@/lib/storage/imagenes-cliente'
import type { ModoSistema } from '@/lib/negocio/modos'
import {
  MAX_DESCRIPCION_NEGOCIO, MAX_NOMBRE_NEGOCIO, MAX_TITULAR_TRANSFERENCIA, formatearCuit, validarNegocioInicial,
  type RedSocial,
} from '@/lib/negocio/negocio-validacion'
import { validarLocalidadNueva } from '@/lib/sucursales/localidades-validacion'
import { generarSlug, validarSucursal } from '@/lib/sucursales/sucursales-validacion'

interface BloqueSucursal {
  // Identificador estable del bloque (para las key y los id de los inputs).
  clave: number
  valores: ValoresSucursal
  localidadNueva: ValoresLocalidadNueva
  usarLocalidadNueva: boolean
}

function bloqueVacio(clave: number): BloqueSucursal {
  return { clave, valores: valoresSucursalVacios, localidadNueva: localidadNuevaVacia, usarLocalidadNueva: false }
}

// Cuerpo de una sucursal tal como lo acepta la API de Sucursales.
function cuerpoSucursal(bloque: BloqueSucursal) {
  const { nombre, direccion, whatsapp, horario, linkMaps, idLocalidad, ofreceRetiro, ofreceDelivery } = bloque.valores
  return {
    nombre,
    direccion,
    whatsapp: whatsapp || null,
    horario: horario || null,
    linkMaps: linkMaps || null,
    ofreceRetiro,
    ofreceDelivery,
    zonasDelivery: ofreceDelivery ? zonasParaEnviar(bloque.valores.zonas) : [],
    ...(bloque.usarLocalidadNueva
      ? { localidadNueva: bloque.localidadNueva }
      : { idLocalidad: Number(idLocalidad) }),
  }
}

function mensajeDe(error: unknown) {
  return error instanceof Error ? error.message : 'Revisá los datos cargados.'
}

// Devuelve el primer error de la sucursal, o null si está bien. Con soloLocal se chequean
// los datos del local y la ubicación, sin la entrega (que se elige en el paso siguiente).
function errorDeSucursal(bloque: BloqueSucursal, soloLocal = false): string | null {
  try {
    if (bloque.usarLocalidadNueva) validarLocalidadNueva(bloque.localidadNueva)
    const cuerpo = cuerpoSucursal(bloque)
    const { nombre, direccion, whatsapp, horario, linkMaps } = cuerpo
    const ofreceRetiro = soloLocal ? true : cuerpo.ofreceRetiro
    const ofreceDelivery = soloLocal ? false : cuerpo.ofreceDelivery
    const zonasDelivery = soloLocal ? [] : cuerpo.zonasDelivery
    // Con localidad nueva el id lo genera la API; acá el 1 solo sirve para validar el resto.
    const idLocalidad = bloque.usarLocalidadNueva ? 1 : Number(bloque.valores.idLocalidad)
    validarSucursal({ nombre, direccion, whatsapp, horario, linkMaps, idLocalidad, ofreceRetiro, ofreceDelivery, zonasDelivery }, false)
    return null
  } catch (error) {
    return mensajeDe(error)
  }
}

const claseInput = 'rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent'

const claseBotonPrimario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

const claseBotonSecundario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50'

type Paso = 'equipo' | 'negocio' | 'local' | 'entrega' | 'cobro'

const titulosPasos: Record<Paso, string> = {
  equipo: '¿Cómo trabajás en tu local?',
  negocio: '¿Cómo se llama tu restaurante?',
  local: '¿Dónde queda tu local?',
  entrega: '¿Cómo entregás tus pedidos?',
  cobro: '¿Cómo cobrás?',
}

const REDES_FORM: { red: RedSocial; etiqueta: string; Icono: typeof IconoInstagram; ejemplo: string }[] = [
  { red: 'instagram', etiqueta: 'Instagram', Icono: IconoInstagram, ejemplo: 'instagram.com/tu_local' },
  { red: 'tiktok', etiqueta: 'TikTok', Icono: IconoTikTok, ejemplo: 'tiktok.com/@tu_local' },
  { red: 'facebook', etiqueta: 'Facebook', Icono: IconoFacebook, ejemplo: 'facebook.com/tu_local' },
]

interface ValoresNegocio {
  nombre: string
  descripcion: string
  instagram: string
  tiktok: string
  facebook: string
}

interface ValoresCobro {
  transferencia: boolean
  titular: string
  alias: string
  cuit: string
}

interface ConfiguracionInicialFormProps {
  localidades: LocalidadOpcion[]
  sucursalesActivas: number
}

export function ConfiguracionInicialForm({ localidades, sucursalesActivas }: ConfiguracionInicialFormProps) {
  const router = useRouter()
  const requiereSucursal = sucursalesActivas === 0

  const [modo, setModo] = useState<ModoSistema | null>(null)
  const pasos: Paso[] = ['equipo', 'negocio']
  if (requiereSucursal) pasos.push('local', 'entrega', 'cobro')
  const totalPasos = pasos.length

  const [paso, setPaso] = useState(1)
  const pasoActual = pasos[paso - 1]
  const [negocio, setNegocio] = useState<ValoresNegocio>({ nombre: '', descripcion: '', instagram: '', tiktok: '', facebook: '' })
  const [cobro, setCobro] = useState<ValoresCobro>({ transferencia: true, titular: '', alias: '', cuit: '' })
  // Logo elegido (opcional): se muestra en la vista previa y se sube al terminar.
  const [logo, setLogo] = useState<{ archivo: File; url: string } | null>(null)
  useEffect(() => () => { if (logo) URL.revokeObjectURL(logo.url) }, [logo])
  const [sucursales, setSucursales] = useState<BloqueSucursal[]>(() => (requiereSucursal ? [bloqueVacio(0)] : []))
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  function actualizarSucursal(clave: number, cambio: (bloque: BloqueSucursal) => BloqueSucursal) {
    setSucursales((actuales) => actuales.map((bloque) => (bloque.clave === clave ? cambio(bloque) : bloque)))
  }

  function elegirLogo(archivo?: File) {
    if (!archivo) return
    const invalida = validarImagen(archivo)
    if (invalida) {
      setError(invalida)
      return
    }
    setError('')
    setLogo({ archivo, url: URL.createObjectURL(archivo) })
  }

  // Cuerpo del negocio para la API: solo lo que se cargó (las redes y la transferencia son opcionales).
  function cuerpoNegocio(conCobro: boolean) {
    const cuerpo: Record<string, string> = { nombre: negocio.nombre, descripcion: negocio.descripcion }
    for (const { red } of REDES_FORM) {
      if (negocio[red].trim()) cuerpo[red] = negocio[red]
    }
    if (conCobro && cobro.transferencia) {
      cuerpo.transferenciaTitular = cobro.titular
      cuerpo.transferenciaAlias = cobro.alias
      cuerpo.transferenciaCuit = cobro.cuit
    }
    return cuerpo
  }

  // Chequeo del paso actual; devuelve el mensaje de error o null.
  function errorDelPaso(): string | null {
    if (pasoActual === 'equipo') return modo ? null : 'Elegí una opción para seguir.'
    if (pasoActual === 'negocio') {
      try {
        validarNegocioInicial(cuerpoNegocio(false))
        return null
      } catch (error) {
        return mensajeDe(error)
      }
    }
    if (pasoActual === 'local') return errorDeSucursal(sucursales[0], true)
    if (pasoActual === 'entrega') return errorDeSucursal(sucursales[0])
    if (pasoActual === 'cobro') {
      if (cobro.transferencia && !(cobro.titular.trim() && cobro.alias.trim() && cobro.cuit.trim())) {
        return 'Para cobrar por transferencia completá el alias, el titular y el CUIT/CUIL.'
      }
      try {
        validarNegocioInicial(cuerpoNegocio(true))
        return null
      } catch (error) {
        return mensajeDe(error)
      }
    }
    return null
  }

  async function enviar() {
    setEnviando(true)
    try {
      const res = await fetch('/api/configuracion-inicial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo, negocio: cuerpoNegocio(true), sucursales: sucursales.map(cuerpoSucursal) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'No se pudo guardar la configuración. Intentá nuevamente.')
        setEnviando(false)
        return
      }
      // El logo es opcional: si falla la subida, el sistema ya quedó configurado y se puede
      // subir después desde Configuración.
      if (logo) await subirImagen('/api/negocio/logo', logo.archivo).catch(() => null)
      // Queda "enviando" a propósito: evita un segundo envío mientras se navega.
      router.replace('/dashboard')
      router.refresh()
    } catch {
      setError('No se pudo conectar con el sistema. Intentá nuevamente más tarde.')
      setEnviando(false)
    }
  }

  function manejarSubmit(evento: FormEvent) {
    evento.preventDefault()
    setError('')
    const mensaje = errorDelPaso()
    if (mensaje) {
      setError(mensaje)
      return
    }
    if (paso < totalPasos) {
      setPaso(paso + 1)
      return
    }
    enviar()
  }

  function volver() {
    setError('')
    setPaso(paso - 1)
  }

  const esUltimoPaso = paso === totalPasos

  return (
    // Mismo tamaño en todos los pasos: la tarjeta no salta y los botones quedan siempre en el mismo lugar.
    <div className="flex w-full max-w-4xl flex-col rounded-3xl bg-surface p-6 shadow-sm md:min-h-[min(42rem,calc(100dvh-6rem))] md:px-8 md:py-6 [@media(max-height:760px)]:py-4">
      <IndicadorPaso paso={paso} totalPasos={totalPasos} titulo={titulosPasos[pasoActual]} />

      {/* key: cada paso es un formulario nuevo, así el foco y la validación nativa arrancan de cero. */}
      <form key={paso} onSubmit={manejarSubmit} className="mt-6 flex flex-1 flex-col gap-4 [@media(max-height:760px)]:mt-5">
        {pasoActual === 'equipo' && <PasoEquipo modo={modo} onElegir={setModo} />}

        {(pasoActual === 'negocio' || pasoActual === 'local' || pasoActual === 'entrega' || pasoActual === 'cobro') && (
          <div className="grid flex-1 gap-x-8 gap-y-4 md:grid-cols-2">
            {pasoActual === 'cobro' ? (
              <PasoCobro cobro={cobro} onCambiar={(cambio) => setCobro((actual) => ({ ...actual, ...cambio }))} />
            ) : pasoActual === 'negocio' ? (
              <PasoNegocio
                valores={negocio}
                onCambiar={(campo, valor) => setNegocio((actual) => ({ ...actual, [campo]: valor }))}
                logoUrl={logo?.url ?? null}
                onElegirLogo={elegirLogo}
                onQuitarLogo={() => setLogo(null)}
                sucursalesExistentes={!requiereSucursal}
              />
            ) : pasoActual === 'entrega' ? (
              sucursales[0] && (
                <div className="flex min-w-0 flex-col">
                  <CamposSucursal
                    idPrefijo={`sucursal-${sucursales[0].clave}-`}
                    modo="entrega"
                    localidades={localidades}
                    {...propsDeBloque(sucursales[0], actualizarSucursal)}
                  />
                </div>
              )
            ) : (
              sucursales[0] && (
                <div className="min-w-0 [@media(max-height:760px)]:[&_input]:py-1.5">
                  <CamposSucursal
                    idPrefijo={`sucursal-${sucursales[0].clave}-`}
                    modo="local"
                    localidades={localidades}
                    bajoNombre={<LinkDeLaCarta nombre={sucursales[0].valores.nombre} />}
                    {...propsDeBloque(sucursales[0], actualizarSucursal)}
                  />
                </div>
              )
            )}
            {pasoActual === 'cobro' ? (
              <VistaPreviaPago cobro={cobro} />
            ) : (
              <VistaPrevia
                valores={negocio}
                logoUrl={logo?.url ?? null}
                local={pasoActual === 'negocio' ? undefined : sucursales[0]?.valores}
                conEntrega={pasoActual === 'entrega'}
              />
            )}
          </div>
        )}

        {error && <AvisoError>{error}</AvisoError>}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
          {paso > 1 ? (
            <button type="button" onClick={volver} disabled={enviando} className={claseBotonSecundario}>
              <ArrowLeft className="size-4" />
              Atrás
            </button>
          ) : <span />}
          <button type="submit" disabled={enviando} className={claseBotonPrimario}>
            {esUltimoPaso ? (enviando ? 'Guardando...' : 'Terminar configuración') : 'Siguiente'}
            {!esUltimoPaso && <ArrowRight className="size-4" />}
          </button>
        </div>
      </form>
    </div>
  )
}

// Conecta un bloque del estado con los callbacks de CamposSucursal.
function propsDeBloque(
  bloque: BloqueSucursal,
  actualizar: (clave: number, cambio: (bloque: BloqueSucursal) => BloqueSucursal) => void,
) {
  return {
    valores: bloque.valores,
    localidadNueva: bloque.localidadNueva,
    usarLocalidadNueva: bloque.usarLocalidadNueva,
    onCambiar: <C extends keyof ValoresSucursal>(campo: C, valor: ValoresSucursal[C]) =>
      actualizar(bloque.clave, (b) => ({ ...b, valores: { ...b.valores, [campo]: valor } })),
    onCambiarLocalidadNueva: (campo: keyof ValoresLocalidadNueva, valor: string) =>
      actualizar(bloque.clave, (b) => ({ ...b, localidadNueva: { ...b.localidadNueva, [campo]: valor } })),
    onUsarLocalidadNueva: (usar: boolean) =>
      actualizar(bloque.clave, (b) => ({ ...b, usarLocalidadNueva: usar })),
  }
}

function IndicadorPaso({ paso, totalPasos, titulo }: { paso: number; totalPasos: number; titulo: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted">Paso {paso} de {totalPasos}</p>
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: totalPasos }, (_, indice) => (
          <span
            key={indice}
            className={`h-1.5 flex-1 rounded-full ${indice < paso ? 'bg-brand' : 'bg-surface-muted'}`}
          />
        ))}
      </div>
      <h1 className="page-title mt-2 [@media(max-height:760px)]:mt-0">{titulo}</h1>
    </div>
  )
}

// Línea de solo lectura bajo el nombre del local: el link sale del nombre (lo genera el servidor).
function LinkDeLaCarta({ nombre }: { nombre: string }) {
  const slug = generarSlug(nombre)
  // El renglón está siempre: si apareciera al escribir, los campos de abajo saltarían.
  return (
    <p className="flex items-center gap-1.5 pb-1 text-xs text-muted [@media(max-height:760px)]:pb-0">
      <IconoLink className="size-3.5" aria-hidden="true" />
      Link de tu carta: <span className={slug ? 'font-medium text-text' : ''}>/{slug || 'tu-local'}</span>
    </p>
  )
}

function PasoNegocio({
  valores,
  onCambiar,
  logoUrl,
  onElegirLogo,
  onQuitarLogo,
  sucursalesExistentes,
}: {
  valores: ValoresNegocio
  onCambiar: (campo: keyof ValoresNegocio, valor: string) => void
  logoUrl: string | null
  onElegirLogo: (archivo?: File) => void
  onQuitarLogo: () => void
  sucursalesExistentes: boolean
}) {
  const inputLogo = useRef<HTMLInputElement>(null)
  return (
      <div className="flex min-w-0 flex-col gap-8 [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:[&_input]:py-1.5">
      <div className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
      <div className="flex flex-col gap-1">
        <label htmlFor="negocio-nombre" className="text-sm font-medium">Nombre</label>
        <input
          id="negocio-nombre" value={valores.nombre} onChange={(e) => onCambiar('nombre', e.target.value)}
          required maxLength={MAX_NOMBRE_NEGOCIO} autoComplete="organization" autoFocus
          placeholder="Ej: Kiddo"
          className={claseInput}
        />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between">
          <label htmlFor="negocio-descripcion" className="text-sm font-medium">
            Descripción <span className="font-normal text-muted">(opcional)</span>
          </label>
          <span className="text-xs text-muted" aria-hidden="true">{valores.descripcion.length}/{MAX_DESCRIPCION_NEGOCIO}</span>
        </div>
        <input
          id="negocio-descripcion" value={valores.descripcion} onChange={(e) => onCambiar('descripcion', e.target.value)}
          maxLength={MAX_DESCRIPCION_NEGOCIO} placeholder="Ej: Hamburguesería"
          className={claseInput}
        />
      </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputLogo.current?.click()}
          aria-label={logoUrl ? 'Cambiar el logo' : 'Subir el logo'}
          className="flex size-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-border text-muted transition-colors hover:border-accent hover:text-accent"
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="Logo elegido" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-6" aria-hidden="true" />
          )}
        </button>
        <input
          ref={inputLogo} type="file" accept={TIPOS_IMAGEN.join(',')} className="sr-only" tabIndex={-1} aria-hidden="true"
          onChange={(e) => { onElegirLogo(e.target.files?.[0]); e.target.value = '' }}
        />
        <div className="flex flex-col">
          <p className="text-sm font-medium">Logo <span className="font-normal text-muted">(opcional)</span></p>
          <p className="text-xs text-muted">{TEXTO_FORMATOS_IMAGEN}</p>
        </div>
        {logoUrl && (
          <button type="button" onClick={onQuitarLogo} className="ml-auto cursor-pointer text-xs text-muted hover:text-danger">
            Quitar
          </button>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Tus redes <span className="font-normal text-muted">(opcional)</span></legend>
        {REDES_FORM.map(({ red, etiqueta, Icono, ejemplo }) => (
          <div key={red} className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-bg text-muted">
              <Icono className="size-5" />
            </span>
            <input
              aria-label={etiqueta} value={valores[red]} onChange={(e) => onCambiar(red, e.target.value)}
              maxLength={200} placeholder={ejemplo} inputMode="url" autoComplete="off"
              className={`${claseInput} min-w-0 flex-1`}
            />
          </div>
        ))}
      </fieldset>

      {sucursalesExistentes && (
        <p className="rounded-2xl bg-bg px-4 py-3 text-sm text-muted">
          Ya hay sucursales activas cargadas: se mantienen como están y podés administrarlas desde Sucursales.
        </p>
      )}
      </div>
  )
}

// Solo lectura: copia cómo se ve la página pública y se completa con lo que se va escribiendo.
function VistaPrevia({ valores, logoUrl, local, conEntrega }: {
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
              <span key={red} className="flex size-10 items-center justify-center rounded-full bg-surface shadow-sm [@media(max-height:760px)]:size-8">
                <Icono className="size-5" />
              </span>
            ))}
          </div>
        )}
        {local && (
          <div className="mt-5 flex w-full flex-col gap-2 [@media(max-height:760px)]:mt-2">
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

// Cobro: el efectivo siempre está; la transferencia pide los datos para que el cliente pueda pagar.
const CAMPOS_TRANSFERENCIA = [
  { campo: 'alias', etiqueta: 'Alias', ejemplo: 'mi.alias.mp', max: 20 },
  { campo: 'titular', etiqueta: 'Titular', ejemplo: 'Nombre y apellido', max: MAX_TITULAR_TRANSFERENCIA },
  { campo: 'cuit', etiqueta: 'CUIT / CUIL', ejemplo: '20123456789', max: 11 },
] as const

function PasoCobro({ cobro, onCambiar }: { cobro: ValoresCobro; onCambiar: (cambio: Partial<ValoresCobro>) => void }) {
  const formas = [
    { etiqueta: 'Efectivo', Icono: Banknote, activa: true, fija: true },
    { etiqueta: 'Transferencia', Icono: Landmark, activa: cobro.transferencia, fija: false },
  ]
  return (
    <div className="flex min-w-0 flex-col gap-4 [@media(max-height:760px)]:gap-1.5 [@media(max-height:760px)]:[&_input]:py-1.5">
      <fieldset className="mb-3 grid grid-cols-2 gap-2 [@media(max-height:760px)]:mb-1">
        <legend className="sr-only">Formas de cobro</legend>
        {formas.map(({ etiqueta, Icono, activa, fija }) => (
          <label
            key={etiqueta}
            title={fija ? 'El efectivo siempre está activo' : undefined}
            className="group flex cursor-pointer items-center gap-2 rounded-full border-2 border-border bg-surface px-2.5 py-2 transition-colors hover:border-accent/50 has-checked:border-accent has-checked:bg-accent-soft has-disabled:cursor-default has-disabled:hover:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="checkbox" className="sr-only" checked={activa} disabled={fija}
              onChange={(e) => onCambiar({ transferencia: e.target.checked })}
            />
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg text-muted transition-colors group-has-checked:bg-brand group-has-checked:text-on-brand">
              <Icono className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{etiqueta}</span>
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-border text-on-brand transition-colors group-has-checked:border-accent group-has-checked:bg-brand"
            >
              <Check className="size-3 opacity-0 group-has-checked:opacity-100" strokeWidth={3} />
            </span>
          </label>
        ))}
      </fieldset>

      {cobro.transferencia ? (
        CAMPOS_TRANSFERENCIA.map(({ campo, etiqueta, ejemplo, max }) => (
          <div key={campo} className="flex flex-col gap-1.5 [@media(max-height:760px)]:gap-0.5">
            <label htmlFor={`cobro-${campo}`} className="text-sm font-medium">{etiqueta}</label>
            <input
              id={`cobro-${campo}`} value={cobro[campo]}
              onChange={(e) => onCambiar({ [campo]: campo === 'cuit' ? e.target.value.replace(/\D/g, '') : e.target.value })}
              required maxLength={max} placeholder={ejemplo}
              autoFocus={campo === 'alias'}
              autoComplete={campo === 'titular' ? 'name' : 'off'}
              autoCapitalize={campo === 'alias' ? 'none' : undefined}
              inputMode={campo === 'cuit' ? 'numeric' : undefined}
              className={claseInput}
            />
          </div>
        ))
      ) : (
        <p className="text-sm text-muted">Activá Transferencia para cargar tus datos.</p>
      )}
    </div>
  )
}

// Solo lectura: copia lo que ve el cliente al pagar y se completa con lo que se va escribiendo.
function VistaPreviaPago({ cobro }: { cobro: ValoresCobro }) {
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
      <div role="img" aria-label="Vista previa del pago" className="flex flex-1 flex-col justify-center gap-2 rounded-2xl bg-bg px-3 py-4 [@media(max-height:760px)]:py-2">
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
  )
}

function PasoEquipo({ modo, onElegir }: { modo: ModoSistema | null; onElegir: (modo: ModoSistema) => void }) {
  return <TarjetasModo nombre="modo" elegido={modo} onElegir={onElegir} grandes />
}
