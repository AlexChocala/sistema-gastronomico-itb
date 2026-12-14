'use client'

// Formulario de Configuración: datos del negocio, logo, redes sociales y datos para
// transferencias. Guarda con
// PATCH /api/negocio; el logo va por /api/negocio/logo. El chequeo previo usa la misma
// validación que la API, solo para avisar antes; la que decide es la API.

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AvisoError } from '@/components/acceso/ElementosAcceso'
import { CircleCheck, IconoFacebook, IconoInstagram, IconoTikTok, ImagePlus, Trash2 } from '@/components/icons'
import { AvisoFlotante } from '@/components/ui/AvisoFlotante'
import {
  TEXTO_FORMATOS_IMAGEN, TIPOS_IMAGEN, quitarImagen, subirImagen, validarImagen,
} from '@/lib/storage/imagenes-cliente'
import {
  MAX_DESCRIPCION_NEGOCIO,
  MAX_LINK_RED_SOCIAL,
  MAX_NOMBRE_NEGOCIO,
  MAX_TITULAR_TRANSFERENCIA,
  REDES_SOCIALES,
  cuitValido,
  validarNegocio,
  type RedSocial,
} from '@/lib/negocio/negocio-validacion'

type CampoTransferencia = 'transferenciaAlias' | 'transferenciaCuit' | 'transferenciaTitular'

type ValoresNegocio = { nombre: string; descripcion: string } & Record<RedSocial | CampoTransferencia, string>

// Forma del negocio que devuelve la API.
type NegocioApi = {
  nombre: string
  descripcion: string | null
  logoUrl: string | null
  tieneLogo: boolean
} & Record<RedSocial | CampoTransferencia, string | null>

// Respuesta de POST y DELETE /api/negocio/logo.
type RespuestaLogo = { mensaje: string; negocio: NegocioApi }

const redes = Object.keys(REDES_SOCIALES) as RedSocial[]

const claseInput =
  'w-full rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none transition-colors focus:border-accent'

const claseBotonPrimario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-6 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

const claseBotonSecundario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50'

function iniciales(nombre: string) {
  return nombre
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0].toUpperCase())
    .join('')
}

function valoresDe(negocio: NegocioApi): ValoresNegocio {
  return {
    nombre: negocio.nombre,
    descripcion: negocio.descripcion ?? '',
    instagram: negocio.instagram ?? '',
    tiktok: negocio.tiktok ?? '',
    facebook: negocio.facebook ?? '',
    transferenciaAlias: negocio.transferenciaAlias ?? '',
    transferenciaCuit: negocio.transferenciaCuit ?? '',
    transferenciaTitular: negocio.transferenciaTitular ?? '',
  }
}

function Seccion({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-3xl bg-surface p-6 shadow-sm">
      <h2 id={id} className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )
}

const ICONOS_RED = { instagram: IconoInstagram, tiktok: IconoTikTok, facebook: IconoFacebook }

// Debajo del CUIT: solo avisa si el número no existe; si está bien, no dice nada.
function AyudaCuit({ id, cuit }: { id: string; cuit: string }) {
  if (cuit.length < 11 || cuitValido(cuit)) return null
  return <p id={id} className="text-xs text-danger">Ese CUIT/CUIL no es válido. Revisá que esté bien escrito.</p>
}

function Contador({ id, actual, maximo }: { id: string; actual: number; maximo: number }) {
  return <span id={id} className="text-xs text-muted">{actual}/{maximo}</span>
}

interface ConfiguracionNegocioFormProps {
  inicial: ValoresNegocio
  logoUrl: string | null
  tieneLogo: boolean
}

export function ConfiguracionNegocioForm({ inicial, logoUrl: logoUrlInicial, tieneLogo: tieneLogoInicial }: ConfiguracionNegocioFormProps) {
  const router = useRouter()
  const [valores, setValores] = useState(inicial)
  const [logo, setLogo] = useState({ logoUrl: logoUrlInicial, tieneLogo: tieneLogoInicial })
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [quitandoLogo, setQuitandoLogo] = useState(false)
  const [subiendoLogo, setSubiendoLogo] = useState(false)
  // Vista previa local mientras se sube: se ve el logo nuevo al instante, atenuado.
  const [previaLogo, setPreviaLogo] = useState<string | null>(null)
  const inputLogo = useRef<HTMLInputElement>(null)
  const ocupadoConLogo = subiendoLogo || quitandoLogo
  // Los avisos del logo van en su sección (los del formulario quedan al final, lejos).
  const [errorLogo, setErrorLogo] = useState('')
  const [avisoLogo, setAvisoLogo] = useState('')

  function cambiar(campo: keyof ValoresNegocio, valor: string) {
    setExito('')
    setValores((actuales) => ({ ...actuales, [campo]: valor }))
  }

  async function manejarSubmit(evento: FormEvent) {
    evento.preventDefault()
    setError('')
    setExito('')
    try {
      validarNegocio(valores, true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisá los datos cargados.')
      return
    }

    setGuardando(true)
    try {
      const res = await fetch('/api/negocio', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(valores),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'No se pudieron guardar los cambios. Intentá nuevamente.')
        return
      }
      // Se muestran los valores tal como quedaron guardados (ej: links con https://).
      setValores(valoresDe(data.negocio))
      setExito('Cambios guardados.')
      // Vuelve a pedir los datos del servidor: así el sidebar muestra el nombre nuevo al
      // instante, sin perder lo que hay en este formulario.
      router.refresh()
    } catch {
      setError('No se pudo conectar con el sistema. Intentá nuevamente más tarde.')
    } finally {
      setGuardando(false)
    }
  }

  async function subirLogo(archivo?: File) {
    if (inputLogo.current) inputLogo.current.value = ''
    if (!archivo) return
    setErrorLogo('')
    setAvisoLogo('')
    const invalida = validarImagen(archivo)
    if (invalida) {
      setErrorLogo(invalida)
      return
    }
    const previa = URL.createObjectURL(archivo)
    setPreviaLogo(previa)
    setSubiendoLogo(true)
    try {
      const data = await subirImagen<RespuestaLogo>('/api/negocio/logo', archivo)
      setLogo({ logoUrl: data.negocio.logoUrl, tieneLogo: data.negocio.tieneLogo })
      setAvisoLogo('Logo guardado.')
      router.refresh()
    } catch (e) {
      // Si falla, queda el logo anterior (el servidor no lo tocó).
      setErrorLogo(e instanceof Error ? e.message : 'No se pudo guardar el logo.')
    } finally {
      setPreviaLogo(null)
      URL.revokeObjectURL(previa)
      setSubiendoLogo(false)
    }
  }

  async function quitarLogo() {
    setErrorLogo('')
    setAvisoLogo('')
    setQuitandoLogo(true)
    try {
      const data = await quitarImagen<RespuestaLogo>('/api/negocio/logo')
      setLogo({ logoUrl: data.negocio.logoUrl, tieneLogo: data.negocio.tieneLogo })
      setAvisoLogo('Logo quitado.')
      router.refresh()
    } catch (e) {
      setErrorLogo(e instanceof Error ? e.message : 'No se pudo quitar el logo.')
    } finally {
      setQuitandoLogo(false)
    }
  }

  const datosTransferencia = [valores.transferenciaTitular, valores.transferenciaAlias, valores.transferenciaCuit]
  const faltanDatos = datosTransferencia.some((dato) => dato.trim()) && datosTransferencia.some((dato) => !dato.trim())

  return (
    <form onSubmit={manejarSubmit} className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
      <Seccion id="seccion-restaurante" titulo="Tu restaurante">
        <div className="flex flex-wrap items-center gap-4">
          {previaLogo || logo.logoUrl ? (
            // URL del bucket o vista previa local: no pasan por next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previaLogo ?? logo.logoUrl ?? undefined}
              alt={previaLogo ? 'Logo nuevo, subiendo' : 'Logo actual del restaurante'}
              className={`size-16 shrink-0 rounded-full object-cover transition-opacity ${previaLogo ? 'opacity-50' : ''}`}
            />
          ) : (
            <span
              aria-label="Sin logo: se muestran las iniciales del restaurante"
              role="img"
              className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-bold text-on-brand ring-4 ring-accent-soft"
            >
              {iniciales(valores.nombre)}
            </span>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap gap-2">
              <input
                ref={inputLogo} type="file" accept={TIPOS_IMAGEN.join(',')} className="sr-only" tabIndex={-1}
                aria-label="Elegir imagen del logo" onChange={(e) => void subirLogo(e.currentTarget.files?.[0])}
              />
              <button
                type="button" onClick={() => inputLogo.current?.click()} disabled={ocupadoConLogo || guardando}
                aria-describedby="logo-ayuda" className={claseBotonSecundario}
              >
                <ImagePlus className="size-4" />
                {subiendoLogo ? 'Subiendo...' : logo.tieneLogo ? 'Cambiar logo' : 'Subir logo'}
              </button>
              {logo.tieneLogo && (
                <button
                  type="button" onClick={quitarLogo} disabled={ocupadoConLogo || guardando}
                  className={`${claseBotonSecundario} text-danger hover:bg-danger/10`}
                >
                  <Trash2 className="size-4" />
                  {quitandoLogo ? 'Quitando...' : 'Quitar'}
                </button>
              )}
            </div>
            <p id="logo-ayuda" className="text-xs text-muted">{TEXTO_FORMATOS_IMAGEN}</p>
            {errorLogo && <p role="alert" className="text-xs text-danger">{errorLogo}</p>}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="negocio-nombre" className="text-sm font-medium">Nombre</label>
            <Contador id="negocio-nombre-contador" actual={valores.nombre.length} maximo={MAX_NOMBRE_NEGOCIO} />
          </div>
          <input
            id="negocio-nombre" value={valores.nombre} onChange={(e) => cambiar('nombre', e.target.value)}
            required maxLength={MAX_NOMBRE_NEGOCIO} autoComplete="organization" placeholder="Ej: Kiddo"
            aria-describedby="negocio-nombre-contador"
            className={claseInput}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="negocio-descripcion" className="text-sm font-medium">
              Descripción <span className="font-normal text-muted">(opcional)</span>
            </label>
            <Contador id="negocio-descripcion-contador" actual={valores.descripcion.length} maximo={MAX_DESCRIPCION_NEGOCIO} />
          </div>
          <input
            id="negocio-descripcion" value={valores.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)}
            maxLength={MAX_DESCRIPCION_NEGOCIO} placeholder="Ej: Hamburguesería"
            aria-describedby="negocio-descripcion-contador"
            className={claseInput}
          />
        </div>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-1 text-sm font-medium">Tus redes <span className="font-normal text-muted">(opcional)</span></legend>
          {redes.map((red) => {
            const Icono = ICONOS_RED[red]
            return (
              <div key={red} className="flex items-center gap-2.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg text-muted">
                  <Icono className="size-5" />
                </span>
                <input
                  aria-label={REDES_SOCIALES[red].etiqueta} value={valores[red]} onChange={(e) => cambiar(red, e.target.value)}
                  type="text" inputMode="url" autoComplete="url" spellCheck={false}
                  maxLength={MAX_LINK_RED_SOCIAL} placeholder={REDES_SOCIALES[red].ejemplo}
                  className={`${claseInput} min-w-0 flex-1`}
                />
              </div>
            )
          })}
        </fieldset>
      </Seccion>

      <Seccion id="seccion-transferencias" titulo="Cobro por transferencia">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="negocio-transferencia-alias" className="text-sm font-medium">Alias</label>
          <input
            id="negocio-transferencia-alias" value={valores.transferenciaAlias}
            onChange={(e) => cambiar('transferenciaAlias', e.target.value)}
            maxLength={20} autoComplete="off" spellCheck={false} placeholder="mi.alias.mp"
            className={claseInput}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="negocio-transferencia-titular" className="text-sm font-medium">Titular</label>
          <input
            id="negocio-transferencia-titular" value={valores.transferenciaTitular}
            onChange={(e) => cambiar('transferenciaTitular', e.target.value)}
            maxLength={MAX_TITULAR_TRANSFERENCIA} autoComplete="off" placeholder="Nombre y apellido"
            className={claseInput}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="negocio-transferencia-cuit" className="text-sm font-medium">CUIT / CUIL</label>
          <input
            id="negocio-transferencia-cuit" value={valores.transferenciaCuit}
            // Solo dígitos: lo demás (letras, guiones, espacios) se descarta al escribir o pegar.
            onChange={(e) => cambiar('transferenciaCuit', e.target.value.replace(/\D/g, ''))}
            maxLength={11} inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="20123456789"
            aria-describedby="ayuda-cuit"
            className={claseInput}
          />
          <AyudaCuit id="ayuda-cuit" cuit={valores.transferenciaCuit} />
        </div>
        {faltanDatos && (
          <p role="status" className="text-xs text-muted">Completá los tres datos para ofrecer transferencia.</p>
        )}
      </Seccion>

      {avisoLogo && <AvisoFlotante mensaje={avisoLogo} onCerrar={() => setAvisoLogo('')} />}

      {/* Barra fija: Guardar siempre a la vista sin recorrer todo el formulario. */}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 lg:col-span-2">
        {error && <div className="min-w-0 flex-1 rounded-2xl bg-surface shadow-lg"><AvisoError>{error}</AvisoError></div>}
        {exito && (
          <p role="status" className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-sm text-success shadow-lg ring-1 ring-border">
            <CircleCheck className="size-4" />
            {exito}
          </p>
        )}
        <button type="submit" disabled={guardando || quitandoLogo} className={`${claseBotonPrimario} shadow-lg`}>
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  )
}
