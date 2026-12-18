// src/app/(panel)/sucursales/page.tsx
// Activas y archivadas comparten pantalla; la URL elige qué lista mostrar.
'use client'

import { Buscador } from '@/components/ui/Buscador'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { ModalCambiosSinGuardar } from '@/components/ui/ModalCambiosSinGuardar'
import { useSalidaConCambios } from '@/lib/utils/useSalidaConCambios'
import { claseBotonAcento, claseBotonIcono, claseBotonSecundario } from '@/components/ui/estilos-formulario'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, Bike, Clock, Globe, Info, Link as IconoLink, MapPin, MonitorPlay, Pencil, Phone, Plus, Power, ShoppingBag, Store } from '@/components/icons'
import { esModo, reglasDelModo, type ModoSistema } from '@/lib/negocio/modos'
import { MAX_SUCURSALES, generarSlug, linkGoogleMaps } from '@/lib/sucursales/sucursales-validacion'
import {
  CamposSucursal, localidadNuevaVacia, valoresSucursalVacios,
} from '@/components/sucursal/CamposSucursal'
import { zonasParaEditar, zonasParaEnviar } from '@/components/sucursal/ZonasDelivery'
import { textoHorario } from '@/lib/sucursales/horario-bloques'
import { EstadoPunto } from '@/components/ui/EstadoPunto'
import { formatearCelular } from '@/components/pedidos/DatosEntrega'
import { HorarioSucursalForm, horarioParaGuardar, useHorarioForm } from '@/components/sucursal/HorarioSucursalForm'
import { AccesosPantallas } from '@/components/sucursal/AccesosPantallas'
import { VistaPrevia, type ValoresNegocio } from '@/components/configuracion/VistasPrevias'

interface Localidad {
  idLocalidad: number
  nombre: string
  provincia: { idProvincia: number; nombre: string }
}

interface Sucursal {
  idSucursal: number
  nombre: string
  slug: string
  direccion: string
  whatsapp: string | null
  horario: string | null
  abierta: boolean
  pausada: boolean
  linkMaps: string | null
  activa: boolean
  ofreceRetiro: boolean
  ofreceDelivery: boolean
  localidadesDelivery: { costoEnvio: number; localidad: { nombre: string; provincia: { nombre: string } } }[]
  idLocalidad: number
  localidad: Localidad
}

const formVacio = valoresSucursalVacios

const PESTANAS = [['local', 'Local'], ['horario', 'Horario'], ['entrega', 'Entrega']] as const
type Pestana = (typeof PESTANAS)[number][0]

const negocioVacio: ValoresNegocio = { nombre: '', descripcion: '', instagram: '', tiktok: '', facebook: '' }

// Sin horario cargado no se anuncia "Abierta": la tarjeta avisa que falta cargarlo.
function EstadoLocal({ sucursal }: { sucursal: Sucursal }) {
  const [texto, color] = !sucursal.activa ? ['Archivada', 'text-muted']
    : sucursal.pausada ? ['Pedidos online pausados', 'text-warning']
    : !sucursal.horario ? [null, '']
    : sucursal.abierta ? ['Abierto', 'text-success'] : ['Cerrado', 'text-muted']
  if (!texto) return null
  return (
    <div className="mt-0.5">
      <EstadoPunto texto={texto} color={color} />
    </div>
  )
}

// Lo que se guardaría: sirve para saber si hay cambios. De las zonas cuentan solo las tildadas,
// porque las localidades cercanas se agregan solas a la lista sin que nadie toque nada.
function huellaDe(valores: typeof formVacio, localidad: typeof localidadNuevaVacia | null) {
  const { nombre, direccion, whatsapp, linkMaps, idLocalidad, ofreceRetiro, ofreceDelivery, zonas } = valores
  return JSON.stringify([nombre, direccion, whatsapp, linkMaps, idLocalidad, localidad, ofreceRetiro, ofreceDelivery, zonasParaEnviar(zonas)])
}

function limpiarNombre(nombre: string) {
  return nombre.replace('Prueba - ', '')
}

export default function SucursalesPage() {
  const router = useRouter()
  const rutaArchivadas = usePathname() === '/sucursales/archivadas'
  const [modo, setModo] = useState<ModoSistema | null>(null)
  // Emprendedor y equipo chico trabajan con un solo local: sin archivadas, búsqueda ni alta.
  const unaSola = modo !== null && reglasDelModo(modo).unaSolaSucursal
  const vista = rutaArchivadas && !unaSola ? 'archivadas' : 'activas'
  const [sucursales, setSucursales] = useState<Sucursal[]>([])
  const [localidades, setLocalidades] = useState<Localidad[]>([])
  const [loading, setLoading] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [pestana, setPestana] = useState<Pestana>('local')
  // Datos del restaurante: solo para dibujar la vista previa.
  const [negocio, setNegocio] = useState<{ valores: ValoresNegocio; logoUrl: string | null }>({ valores: negocioVacio, logoUrl: null })
  const [editandoId, setEditandoId] = useState<number | null>(null)
  const tituloFormulario = useRef<HTMLHeadingElement>(null)
  const [usarLocalidadNueva, setUsarLocalidadNueva] = useState(false)
  const [error, setError] = useState('')
  const limiteAlcanzado = sucursales.length >= MAX_SUCURSALES
  const [busqueda, setBusqueda] = useState('')
  // Horario de pedidos online del formulario (se guarda junto con la sucursal).
  const horario = useHorarioForm()
  // Sucursal cuyos links de acceso de pantallas se están manejando.
  const [pantallasDe, setPantallasDe] = useState<{ idSucursal: number; nombre: string } | null>(null)

  const [form, setForm] = useState(formVacio)
  const [localidadNueva, setLocalidadNueva] = useState(localidadNuevaVacia)

  // Link de la carta. Sale del nombre: al renombrar un local, cambia con él.
  // El link anterior queda redirigiendo al nuevo (ver cambiarSlug en el servidor).
  const [slug, setSlug] = useState('')
  const [slugOriginal, setSlugOriginal] = useState('')
  const slugCambio = editandoId !== null && slug !== slugOriginal
  // Horario tal como se va a leer en la carta, para la vista previa.
  const horarioCargado = horarioParaGuardar(horario.estado)
  const horarioVistaPrevia = 'error' in horarioCargado ? '' : textoHorario(horarioCargado.franjas) ?? ''

  // Cambios sin guardar: antes de cerrar el formulario o irse de la pantalla, se pregunta.
  const [huellaInicial, setHuellaInicial] = useState('')
  // A dónde quería ir mientras se le pregunta (null = no se está preguntando; '' = volver a la lista).
  const [salida, setSalida] = useState<string | null>(null)
  // Destino pendiente cuando eligió guardar antes de salir.
  const salidaTrasGuardar = useRef('')
  const formulario = useRef<HTMLFormElement>(null)
  const hayCambios = mostrarForm && (horario.estado.tocado || huellaDe(form, usarLocalidadNueva ? localidadNueva : null) !== huellaInicial)
  const [preguntarSalida] = useState(() => (ruta: string) => setSalida(ruta))
  useSalidaConCambios(hayCambios, preguntarSalida)

  async function cargarDatos() {
    setLoading(true)
    const res = await fetch('/api/sucursales')
    const data = await res.json()
    setSucursales(data.sucursales ?? [])
    setLocalidades(data.localidades ?? [])
    setModo(esModo(data.modo) ? data.modo : null)
    setLoading(false)
    // El selector de la barra superior sale del layout (servidor): hay que volver a pedirlo.
    router.refresh()
  }

  // Carga inicial: `loading` ya arranca en true, así que el efecto solo setea estado
  // cuando llega la respuesta (no en el mismo render). Si la pantalla se desmonta
  // antes, se descarta la respuesta.
  useEffect(() => {
    let paginaActiva = true

    async function cargarInicial() {
      const res = await fetch('/api/sucursales')
      const data = await res.json()
      if (!paginaActiva) return
      setSucursales(data.sucursales ?? [])
      setLocalidades(data.localidades ?? [])
      setModo(esModo(data.modo) ? data.modo : null)
      setLoading(false)
    }

    async function cargarNegocio() {
      const res = await fetch('/api/negocio')
      const data = await res.json().catch(() => null)
      if (!paginaActiva || !data?.negocio) return
      const { nombre, descripcion, instagram, tiktok, facebook, logoUrl } = data.negocio
      setNegocio({
        valores: {
          nombre: nombre ?? '', descripcion: descripcion ?? '', instagram: instagram ?? '',
          tiktok: tiktok ?? '', facebook: facebook ?? '',
        },
        logoUrl: logoUrl ?? null,
      })
    }

    void cargarInicial()
    void cargarNegocio()
    return () => {
      paginaActiva = false
    }
  }, [])

  function reiniciarSlug(valor = '') {
    setSlug(valor)
    setSlugOriginal(valor)
  }

  function abrirNuevo() {
    setEditandoId(null)
    setForm(formVacio)
    setLocalidadNueva(localidadNuevaVacia)
    setUsarLocalidadNueva(false)
    setHuellaInicial(huellaDe(formVacio, null))
    salidaTrasGuardar.current = ''
    reiniciarSlug()
    horario.reiniciar()
    setError('')
    setPestana('local')
    setMostrarForm(true)
  }

  function abrirEditar(s: Sucursal) {
    setEditandoId(s.idSucursal)
    salidaTrasGuardar.current = ''
    const valores = {
      nombre: s.nombre,
      direccion: s.direccion,
      whatsapp: s.whatsapp ?? '',
      horario: s.horario ?? '',
      linkMaps: s.linkMaps ?? '',
      idLocalidad: String(s.idLocalidad),
      ofreceRetiro: s.ofreceRetiro,
      ofreceDelivery: s.ofreceDelivery,
      zonas: zonasParaEditar(s.localidadesDelivery),
    }
    setForm(valores)
    setHuellaInicial(huellaDe(valores, null))
    setLocalidadNueva(localidadNuevaVacia)
    setUsarLocalidadNueva(false)
    reiniciarSlug(s.slug)
    horario.cargar(s.idSucursal)
    setError('')
    setPestana('local')
    setMostrarForm(true)
    // Esperar a que se abra el formulario. También funciona al volver a editar la
    // misma sucursal cuando el formulario ya estaba abierto fuera de la vista.
    requestAnimationFrame(() => {
      const titulo = tituloFormulario.current
      titulo?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
      titulo?.focus({ preventScroll: true })
    })
  }

  function cerrarForm() {
    setMostrarForm(false)
    setEditandoId(null)
    setForm(formVacio)
    setLocalidadNueva(localidadNuevaVacia)
    setUsarLocalidadNueva(false)
    reiniciarSlug()
    horario.reiniciar()
    setError('')
  }

  function intentarCerrar() {
    if (hayCambios) setSalida('')
    else cerrarForm()
  }

  function salirA(destino: string) {
    cerrarForm()
    if (destino) router.push(destino)
  }

  function cambiarCampo(campo: string, valor: unknown) {
    setForm((actual) => ({ ...actual, [campo]: valor }))
    if (campo === 'nombre' && editandoId !== null && typeof valor === 'string') {
      // Si vuelve al nombre original, también vuelve el link que ya tenía.
      const nombreAnterior = sucursales.find((s) => s.idSucursal === editandoId)?.nombre
      setSlug(valor === nombreAnterior ? slugOriginal : generarSlug(valor))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!usarLocalidadNueva && !form.idLocalidad) {
      setPestana('local')
      setError('Elegí la localidad de las sugerencias, o cargala a mano.')
      return
    }

    const horarioListo = horarioParaGuardar(horario.estado)
    if ('error' in horarioListo) {
      setPestana('horario')
      setError(horarioListo.error)
      return
    }

    const esEdicion = editandoId !== null
    const url = esEdicion ? `/api/sucursales/${editandoId}` : '/api/sucursales'
    const method = esEdicion ? 'PUT' : 'POST'

    const body: Record<string, unknown> = {
      nombre: form.nombre,
      direccion: form.direccion,
      whatsapp: form.whatsapp || null,
      linkMaps: form.linkMaps || null,
      ofreceRetiro: form.ofreceRetiro,
      ofreceDelivery: form.ofreceDelivery,
      zonasDelivery: form.ofreceDelivery ? zonasParaEnviar(form.zonas) : [],
    }

    if (usarLocalidadNueva) {
      body.localidadNueva = localidadNueva
    } else {
      body.idLocalidad = Number(form.idLocalidad)
    }

    // El link solo se manda si cambió (en el alta lo genera el servidor).
    if (slugCambio) body.slug = slug

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Error al guardar la sucursal')
      return
    }

    // El horario solo se guarda si se cargó o se tocó: así una sucursal con el texto viejo no lo pierde.
    const idGuardado: number | undefined = esEdicion ? editandoId : data.sucursal?.idSucursal
    if (idGuardado !== undefined && (horario.estado.tocado || horarioListo.franjas.length > 0)) {
      const resHorario = await fetch(`/api/sucursales/${idGuardado}/horario-online`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pausaPedidosOnline: horarioListo.pausa, horarios: horarioListo.franjas }),
      })
      if (!resHorario.ok) {
        const datosHorario = await resHorario.json().catch(() => null)
        setError(`La sucursal se guardó, pero no el horario: ${datosHorario?.error ?? 'error al guardar.'}`)
        cargarDatos()
        return
      }
    }

    salirA(salidaTrasGuardar.current)
    cargarDatos()
  }

  async function toggleActiva(s: Sucursal) {
    setError('')
    const method = s.activa ? 'DELETE' : 'PATCH'
    const res = await fetch(`/api/sucursales/${s.idSucursal}`, { method })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'No se pudo cambiar el estado de la sucursal')
      return
    }
    cargarDatos()
  }

  const activas = sucursales.filter((s) => s.activa)
  const archivadas = sucursales.filter((s) => !s.activa)
  const sucursalesVisibles = (vista === 'activas' ? activas : archivadas).filter((s) =>
    limpiarNombre(s.nombre).toLowerCase().includes(busqueda.trim().toLowerCase())
  )

  return (
    <main className="pagina">
      <div className="flex flex-col gap-6">
        <EncabezadoGestion
          titulo={unaSola ? 'Sucursal' : 'Sucursales'}
          descripcion={unaSola
            ? 'Los datos de tu local: dirección, horario y entrega.'
            : `Gestioná los locales del sistema.${loading ? '' : ` ${sucursales.length} de ${MAX_SUCURSALES} sucursales.`}`}
          acciones={(mostrarForm || (!loading && !unaSola)) && (
            <button
              type="button"
              onClick={mostrarForm ? intentarCerrar : abrirNuevo}
              // La API también lo valida; esto solo evita abrir un formulario que va a fallar.
              disabled={!mostrarForm && limiteAlcanzado}
              title={!mostrarForm && limiteAlcanzado ? `Llegaste al máximo de ${MAX_SUCURSALES} sucursales.` : undefined}
              className={mostrarForm ? claseBotonSecundario : claseBotonAcento}
            >
              {mostrarForm ? <ArrowLeft className="size-4" /> : <Plus className="size-4" />}
              {mostrarForm ? (unaSola ? 'Volver a la sucursal' : 'Volver a sucursales') : 'Nueva sucursal'}
            </button>
          )}
          vistas={!mostrarForm && !loading && !unaSola && (
            <nav aria-label="Estado de las sucursales" className="segmentado">
          {([
            { valor: 'activas', texto: 'Activas', href: '/sucursales', cantidad: activas.length },
            { valor: 'archivadas', texto: 'Archivadas', href: '/sucursales/archivadas', cantidad: archivadas.length },
          ] as const).map((opcion) => (
            <Link
              key={opcion.valor}
              href={opcion.href}
              aria-current={vista === opcion.valor ? 'page' : undefined}
              className="segmentado-item"
            >
              {opcion.texto}
              <span className="rounded-full bg-bg px-2 text-xs tabular-nums text-muted">{opcion.cantidad}</span>
            </Link>
          ))}
        </nav>
          )}
          buscador={!mostrarForm && !loading && !unaSola && <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar sucursal" etiqueta="Buscar sucursal" />}
        />

        {mostrarForm && (
          <form
            ref={formulario}
            onSubmit={handleSubmit}
            // Un campo obligatorio de otra pestaña no puede recibir el aviso: primero se muestra.
            onInvalidCapture={(e) => {
              const destino = (e.target as HTMLElement).closest<HTMLElement>('[data-pestana]')?.dataset.pestana
              if (destino && destino !== pestana) flushSync(() => setPestana(destino as Pestana))
            }}
            className="flex flex-col gap-4"
          >
            <h2 ref={tituloFormulario} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold outline-none">{editandoId !== null ? 'Editar sucursal' : 'Nueva sucursal'}</h2>

            <div className="segmentado" role="group" aria-label="Partes del formulario">
              {PESTANAS.map(([valor, texto]) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={pestana === valor}
                  onClick={() => setPestana(valor)}
                  className={`segmentado-item cursor-pointer ${pestana === valor ? 'bg-surface font-medium text-text shadow-sm' : 'text-muted hover:text-text'}`}
                >
                  {texto}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-5 rounded-3xl bg-surface p-4 shadow-sm sm:p-6">
              <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
                {/* Las tres partes comparten lugar: la tarjeta no cambia de tamaño entre pestañas. */}
                <div className="grid">
                  {PESTANAS.map(([valor]) => (
                    <div key={valor} data-pestana={valor} className={`flex min-w-0 flex-col [grid-area:1/1] ${pestana === valor ? '' : 'max-lg:hidden lg:invisible'}`}>
                      {valor === 'horario' ? (
                        <HorarioSucursalForm estado={horario.estado} onCambiar={horario.setEstado} />
                      ) : (
                        <CamposSucursal
                          modo={valor}
                          idPrefijo={valor === 'entrega' ? 'entrega-' : ''}
                          bajoNombre={
                            <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                              <IconoLink className="size-3.5" aria-hidden="true" />
                              Link de tu carta: <span className="font-medium text-text">/{(editandoId !== null ? slug : generarSlug(form.nombre)) || 'tu-local'}</span>
                              {slugCambio && <span className="w-full">{`El link anterior (/${slugOriginal}) va a seguir funcionando.`}</span>}
                            </p>
                          }
                          valores={form}
                          localidadNueva={localidadNueva}
                          usarLocalidadNueva={usarLocalidadNueva}
                          localidades={localidades}
                          onCambiar={cambiarCampo}
                          onCambiarLocalidadNueva={(campo, valorNuevo) => setLocalidadNueva((actual) => ({ ...actual, [campo]: valorNuevo }))}
                          onUsarLocalidadNueva={setUsarLocalidadNueva}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <VistaPrevia valores={negocio.valores} logoUrl={negocio.logoUrl} local={{ ...form, horario: horarioVistaPrevia }} conEntrega />
              </div>

              {error && <p role="alert" className="rounded-2xl bg-danger-surface px-4 py-3 text-sm text-danger">{error}</p>}

              <div className="flex justify-end gap-3 border-t border-border pt-4 max-sm:grid max-sm:grid-cols-2">
                <button type="button" onClick={intentarCerrar} className={claseBotonSecundario}>Cancelar</button>
                <button type="submit" onClick={() => { salidaTrasGuardar.current = '' }} className={claseBotonAcento}>{editandoId !== null ? 'Guardar cambios' : 'Crear sucursal'}</button>
              </div>
            </div>
          </form>
        )}

        {error && !mostrarForm && <p className="text-sm text-danger">{error}</p>}

        {!mostrarForm && (<>
        {loading ? (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando...</p>
        ) : sucursalesVisibles.length === 0 ? (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">
            {busqueda.trim()
              ? 'No se encontraron sucursales con esa búsqueda.'
              : vista === 'archivadas' ? 'No hay sucursales archivadas.' : 'No hay sucursales activas.'}
          </p>
        ) : (
          <div className="grid-cards [--card-min:18rem]">
            {sucursalesVisibles.map((s) => (
              <article key={s.idSucursal} className="panel-card flex flex-col gap-4 transition-shadow hover:shadow-md">
                <div className="flex items-center gap-3">
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Store className="size-7" strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold leading-tight">{limpiarNombre(s.nombre)}</h3>
                    <EstadoLocal sucursal={s} />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {s.ofreceRetiro && (
                    <span className="chip whitespace-nowrap bg-bg text-text"><ShoppingBag className="size-4" strokeWidth={2} />Retiro</span>
                  )}
                  {s.ofreceDelivery && (
                    <span className="chip whitespace-nowrap bg-bg text-text">
                      <Bike className="size-4" strokeWidth={2} />
                      {s.localidadesDelivery.length > 0
                        ? `Delivery · ${s.localidadesDelivery.length} ${s.localidadesDelivery.length === 1 ? 'zona' : 'zonas'}`
                        : 'Delivery'}
                    </span>
                  )}
                  {s.ofreceDelivery && s.localidadesDelivery.length === 0 && (
                    <span className="chip whitespace-nowrap bg-warning-surface text-text"><Info className="size-4 text-warning" strokeWidth={2} />Falta configurar delivery</span>
                  )}
                </div>

                <ul className="flex flex-col gap-2 text-sm">
                  <li>
                    {/* Toda la dirección es el link a Google Maps. */}
                    <a
                      href={linkGoogleMaps(s.direccion, s.localidad.nombre, s.localidad.provincia.nombre, s.linkMaps)}
                      target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-start gap-2 hover:text-accent hover:underline"
                    >
                      <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
                      {s.direccion}, {s.localidad.nombre}
                    </a>
                  </li>
                  <li className="flex items-start gap-2">
                    <Clock className={`mt-0.5 size-4 shrink-0 ${s.horario ? 'text-muted' : 'text-warning'}`} />
                    {s.horario ?? 'Sin horario cargado'}
                  </li>
                  {s.whatsapp && (
                    <li className="flex items-center gap-2">
                      <Phone className="size-4 shrink-0 text-muted" />
                      {formatearCelular(s.whatsapp)}
                    </li>
                  )}
                </ul>

                <div className="mt-auto">
                  {/* URL pública del menú. Se edita desde el formulario; los links viejos redirigen a este. */}
                  <a href={`/${s.slug}`} target="_blank" rel="noopener noreferrer" className={`${claseBotonSecundario} w-full px-3!`}>
                    <Globe className="size-4" />
                    Ver carta
                  </a>
                </div>

                {/* Como en Productos: línea y botones redondos al centro. */}
                <div className="flex justify-center gap-2 border-t border-border pt-4">
                    <button
                      type="button"
                      onClick={() => abrirEditar(s)}
                      aria-label={`Editar ${limpiarNombre(s.nombre)}`}
                      title="Editar"
                      className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                    >
                      <Pencil className="size-4" />
                    </button>
                    {/* Links de las pantallas de Cocina y del cliente: se usa una vez por equipo, por eso va discreto. */}
                    <button
                      type="button"
                      onClick={() => setPantallasDe(s)}
                      aria-label={`Pantallas de ${limpiarNombre(s.nombre)}`}
                      title="Pantallas"
                      className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                    >
                      <MonitorPlay className="size-4" />
                    </button>
                    {!unaSola && <button
                      type="button"
                      onClick={() => toggleActiva(s)}
                      aria-label={`${s.activa ? 'Desactivar' : 'Reactivar'} ${limpiarNombre(s.nombre)}`}
                      title={s.activa ? 'Desactivar' : 'Reactivar'}
                      className={`${claseBotonIcono} ${s.activa ? 'text-muted hover:bg-danger/10 hover:text-danger' : 'text-success hover:bg-success/10'}`}
                    >
                      <Power className="size-4" />
                    </button>}
                </div>
              </article>
            ))}
          </div>
        )}
        </>)}
      </div>
      {salida !== null && (
        <ModalCambiosSinGuardar
          ocupado={false}
          onGuardar={() => {
            salidaTrasGuardar.current = salida
            // Primero se cierra el aviso: así la validación puede mostrar el campo que falte.
            flushSync(() => setSalida(null))
            formulario.current?.requestSubmit()
          }}
          onDescartar={() => { setSalida(null); salirA(salida) }}
          onSeguir={() => setSalida(null)}
        />
      )}
      {pantallasDe && <AccesosPantallas idSucursal={pantallasDe.idSucursal} nombre={limpiarNombre(pantallasDe.nombre)} onCerrar={() => setPantallasDe(null)} />}
    </main>
  )
}

