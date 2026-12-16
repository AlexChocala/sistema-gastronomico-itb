// src/app/(panel)/usuarios/page.tsx
// Usuarios activos y archivados en la misma pantalla: la URL elige la vista
// (/usuarios o /usuarios/archivados, que reutiliza este componente). Los archivados son
// los mismos usuarios en otro estado, por eso comparten tabla, búsqueda y filtros.
'use client'

import { MAX_NOMBRE_USUARIO, MAX_EMAIL } from '@/lib/usuarios/usuarios-validacion'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ModalCambiosSinGuardar } from '@/components/ui/ModalCambiosSinGuardar'
import { useSalidaConCambios } from '@/lib/utils/useSalidaConCambios'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ArrowUpDown, Copy, KeyRound, LockKeyhole, Pencil, Plus, Power, RotateCcw, ShieldCheck, Store, Trash2, X, Mail, User, type LucideIcon } from '@/components/icons'
import { Buscador } from '@/components/ui/Buscador'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { Desplegable } from '@/components/ui/Desplegable'
import { ExportarImportar } from '@/components/ui/ExportarImportar'
import { hoyEnArgentina } from '@/lib/reportes/fechas'
import { esModo, reglasDelModo, type ModoSistema } from '@/lib/negocio/modos'
import { etiquetaRol, rolSinSucursal } from '@/lib/usuarios/roles'
import type { DatosExportables } from '@/lib/utils/exportar'
import { claseBotonAcento, claseBotonIcono, claseBotonPie, claseBotonSecundario, clasePieVentana } from '@/components/ui/estilos-formulario'

const COLUMNAS_EXPORTAR = ['ID', 'Nombre', 'Apellido', 'Email', 'Rol', 'Sucursal', 'Estado']

interface Usuario {
  idUsuario: number
  nombre: string
  apellido: string
  email: string
  activo: boolean
  fotoPerfilPath: string | null
  fotoPerfilUrl: string | null
  idRol: number
  rol: { idRol: number; nombre: string }
  idSucursal: number | null
  sucursal: { idSucursal: number; nombre: string } | null
}

interface Rol {
  idRol: number
  nombre: string
}

interface Sucursal {
  idSucursal: number
  nombre: string
}

const claseCampo =
  'w-full rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none transition-colors focus:border-accent'
type Vista = 'activos' | 'archivados'
type Orden = 'nombre' | 'apellido' | 'rol' | 'sucursal'

const ORDENES: { valor: Orden; texto: string }[] = [
  { valor: 'nombre', texto: 'Ordenar por nombre' },
  { valor: 'apellido', texto: 'Ordenar por apellido' },
  { valor: 'rol', texto: 'Ordenar por rol' },
  { valor: 'sucursal', texto: 'Ordenar por sucursal' },
]

function compararUsuarios(orden: Orden) {
  const texto = (u: Usuario) => ({
    nombre: `${u.nombre} ${u.apellido}`,
    apellido: `${u.apellido} ${u.nombre}`,
    rol: etiquetaRol(u.rol.nombre),
    sucursal: textoSucursal(u),
  })[orden]
  return (a: Usuario, b: Usuario) =>
    texto(a).localeCompare(texto(b), 'es') || `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`, 'es')
}

function nombreSucursal(nombre: string) {
  return nombre.replace('Prueba - ', '')
}

function iniciales(u: Usuario) {
  return `${u.nombre[0] ?? ''}${u.apellido[0] ?? ''}`.toUpperCase()
}

// Sucursal que se muestra en la tabla y en la exportación.
function textoSucursal(u: Usuario) {
  if (u.sucursal) return nombreSucursal(u.sucursal.nombre)
  return rolSinSucursal(u.rol.nombre) ? 'Todas las sucursales' : ''
}

// Campo con label para el modal del formulario. Sin `id`, el label es un texto: los
// desplegables se nombran solos (aria-label) y no son un <input> al que apuntar.
function Campo({
  id,
  label,
  className = '',
  icono: Icono,
  children,
}: {
  id?: string
  label: string
  // Ícono decorativo dentro del campo, a la izquierda.
  icono?: LucideIcon
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {id ? <label htmlFor={id} className="text-sm">{label}</label> : <span className="text-sm">{label}</span>}
      {Icono ? (
        <div className="relative [&>input]:w-full [&>input]:pl-11">
          <Icono aria-hidden className="pointer-events-none absolute top-1/2 left-4 z-10 size-4 -translate-y-1/2 text-accent" />
          {children}
        </div>
      ) : children}
    </div>
  )
}

type FormUsuario = {
  nombre: string
  apellido: string
  email: string
  idRol: number | null
  idSucursal: number | null
}

const formVacio: FormUsuario = {
  nombre: '',
  apellido: '',
  email: '',
  idRol: null,
  idSucursal: null,
}

// Las dos listas a la vez: así el selector Activos | Archivados muestra cuántos hay en cada una.
async function pedirUsuarios() {
  const [resActivos, resArchivados] = await Promise.all([
    fetch('/api/usuarios', { cache: 'no-store' }),
    fetch('/api/usuarios?estado=archivados', { cache: 'no-store' }),
  ])
  if ([resActivos.status, resArchivados.status].some((estado) => estado === 401 || estado === 403)) return null
  const [activos, archivados] = await Promise.all([resActivos.json(), resArchivados.json()])
  return { ...activos, archivados: (archivados.usuarios ?? []) as Usuario[] }
}

export default function UsuariosPage() {
  const router = useRouter()
  const rutaArchivados = usePathname() === '/usuarios/archivados'
  const [modo, setModo] = useState<ModoSistema | null>(null)
  const reglas = modo ? reglasDelModo(modo) : null
  // Emprendedor: trabaja solo, no hay a quién sumar ni archivar. Equipo chico: hasta el tope.
  const soloDueno = reglas?.maxUsuarios === 1
  const vista: Vista = rutaArchivados && !soloDueno ? 'archivados' : 'activos'

  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [archivados, setArchivados] = useState<Usuario[]>([])
  const [busqueda, setBusqueda] = useState('')
  const [filtroRol, setFiltroRol] = useState('')
  const [filtroSucursal, setFiltroSucursal] = useState('')
  const [orden, setOrden] = useState<Orden>('nombre')
  const [roles, setRoles] = useState<Rol[]>([])
  const [sucursales, setSucursales] = useState<Sucursal[]>([])
  const [esAdmin, setEsAdmin] = useState(false)
  const [idUsuarioSesion, setIdUsuarioSesion] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [editandoId, setEditandoId] = useState<number | null>(null)
  // Contraseña temporal a mostrar, junto con el texto que explica de dónde viene
  // (alta de usuario o restablecimiento).
  const [passwordGenerada, setPasswordGenerada] = useState<{ password: string; texto: string } | null>(null)
  const [confirmarRestablecer, setConfirmarRestablecer] = useState<Usuario | null>(null)
  const [error, setError] = useState('')

  const usuarioEditado = usuarios.find((u) => u.idUsuario === editandoId) ?? null

  const [form, setForm] = useState(formVacio)
  // Cambios sin guardar: antes de cerrar el formulario se pregunta.
  const [huellaInicial, setHuellaInicial] = useState('')
  const [preguntando, setPreguntando] = useState(false)
  const formulario = useRef<HTMLFormElement>(null)
  const hayCambios = mostrarForm && JSON.stringify(form) !== huellaInicial
  // La ventana tapa el menú: solo importa el aviso al recargar o cerrar.
  const [sinEnlaces] = useState(() => () => {})
  useSalidaConCambios(hayCambios, sinEnlaces)
  const rolElegido = roles.find((r) => r.idRol === form.idRol) ?? null
  // El admin no elige sucursal: trabaja con todas.
  const llevaSucursal = !rolElegido || !rolSinSucursal(rolElegido.nombre)

  function aplicarDatos(data: NonNullable<Awaited<ReturnType<typeof pedirUsuarios>>>) {
    setUsuarios(data.usuarios ?? [])
    setArchivados(data.archivados)
    setRoles(data.roles ?? [])
    setSucursales(data.sucursales ?? [])
    setEsAdmin(data.esAdmin ?? false)
    setIdUsuarioSesion(data.idUsuarioSesion ?? null)
    setModo(esModo(data.modo) ? data.modo : null)
    setLoading(false)
  }

  async function cargarDatos() {
    setLoading(true)
    const data = await pedirUsuarios()
    if (!data) {
      router.replace('/dashboard')
      return
    }
    aplicarDatos(data)
    // La barra superior y el resto del panel salen del layout (servidor): se vuelven a pedir.
    router.refresh()
  }

  useEffect(() => {
    let paginaActiva = true

    async function cargarInicial() {
      const data = await pedirUsuarios()
      if (!data) {
        router.replace('/dashboard')
        return
      }
      if (paginaActiva) aplicarDatos(data)
    }

    void cargarInicial()
    return () => {
      paginaActiva = false
    }
  }, [router])

  // El modal del formulario se cierra con Escape.
  useEffect(() => {
    if (!mostrarForm) return
    function alPresionarTecla(e: KeyboardEvent) {
      // Si un desplegable o el aviso ya usaron el Escape, el formulario queda abierto.
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (hayCambios) setPreguntando(true)
      else cerrarForm()
    }
    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  })

  // La confirmación de restablecer contraseña también se cierra con Escape.
  useEffect(() => {
    if (!confirmarRestablecer) return
    function alPresionarTecla(e: KeyboardEvent) {
      if (e.key === 'Escape') setConfirmarRestablecer(null)
    }
    window.addEventListener('keydown', alPresionarTecla)
    return () => window.removeEventListener('keydown', alPresionarTecla)
  }, [confirmarRestablecer])

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  function abrirNuevo() {
    setEditandoId(null)
    setForm(formVacio)
    setHuellaInicial(JSON.stringify(formVacio))
    setError('')
    setMostrarForm(true)
  }

  function abrirEditar(u: Usuario) {
    setEditandoId(u.idUsuario)
    const valores = {
      nombre: u.nombre,
      apellido: u.apellido,
      email: u.email,
      idRol: u.idRol,
      idSucursal: u.idSucursal,
    }
    setForm(valores)
    setHuellaInicial(JSON.stringify(valores))
    setError('')
    setMostrarForm(true)
  }

  function cerrarForm() {
    setMostrarForm(false)
    setEditandoId(null)
    setForm(formVacio)
    setError('')
  }

  function intentarCerrar() {
    if (hayCambios) setPreguntando(true)
    else cerrarForm()
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    // Los desplegables no son <select required>: se validan acá.
    if (form.idRol === null) {
      setError('Elegí el rol del usuario.')
      return
    }
    if (llevaSucursal && form.idSucursal === null) {
      setError('Elegí la sucursal donde trabaja.')
      return
    }

    const esEdicion = editandoId !== null
    const url = esEdicion ? `/api/usuarios/${editandoId}` : '/api/usuarios'
    const method = esEdicion ? 'PUT' : 'POST'

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, idSucursal: llevaSucursal ? form.idSucursal : null }),
    })

    const data = await res.json()

    if (!res.ok) {
      setError(data.error || 'Error al guardar el usuario')
      return
    }

    if (!esEdicion && data.passwordGenerada) {
      setPasswordGenerada({ password: data.passwordGenerada, texto: 'Usuario creado. Compartí esta contraseña temporal:' })
    }
    cerrarForm()
    cargarDatos()
  }

  async function archivarUsuario(u: Usuario) {
    setError('')
    const res = await fetch(`/api/usuarios/${u.idUsuario}`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'No se pudo cambiar el estado del usuario')
      return
    }
    cargarDatos()
  }

  async function restablecerContrasena(u: Usuario) {
    setError('')
    setConfirmarRestablecer(null)
    const res = await fetch(`/api/usuarios/${u.idUsuario}/restablecer-contrasena`, { method: 'POST' })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'No se pudo restablecer la contraseña')
      return
    }
    setPasswordGenerada({
      password: data.passwordGenerada,
      texto: `Contraseña de ${u.nombre} ${u.apellido} restablecida. Compartí esta contraseña temporal:`,
    })
  }

  async function quitarFotoPerfil(u: Usuario) {
    setError('')
    const res = await fetch(`/api/usuarios/${u.idUsuario}/foto-perfil`, { method: 'DELETE' })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'No se pudo quitar la foto de perfil')
      return
    }
    // Se actualiza la lista sin pasar por "Cargando...", para que el modal siga abierto.
    const actualizados = await pedirUsuarios()
    if (actualizados) aplicarDatos(actualizados)
    // Si era la foto del propio admin, la barra superior también tiene que cambiar.
    router.refresh()
  }

  // PATCH sin cuerpo: reactiva la cuenta (la misma API que usaba la pantalla de archivados).
  async function reactivarUsuario(u: Usuario) {
    setError('')
    const res = await fetch(`/api/usuarios/${u.idUsuario}`, { method: 'PATCH' })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error || 'No se pudo reactivar el usuario')
      return
    }
    cargarDatos()
  }

  // Búsqueda por nombre, apellido o email, filtros y orden: sobre la lista de la vista elegida.
  const textoBuscado = busqueda.trim().toLocaleLowerCase('es')
  const usuariosVisibles = (vista === 'activos' ? usuarios : archivados)
    .filter((u) => {
      const coincideTexto = !textoBuscado
        || [u.nombre, u.apellido, `${u.nombre} ${u.apellido}`, u.email].some((valor) => valor.toLocaleLowerCase('es').includes(textoBuscado))
      const coincideRol = !filtroRol || String(u.idRol) === filtroRol
      const coincideSucursal = !filtroSucursal
        || (filtroSucursal === 'todas' ? u.idSucursal === null : String(u.idSucursal) === filtroSucursal)
      return coincideTexto && coincideRol && coincideSucursal
    })
    .sort(compararUsuarios(orden))
  const hayFiltros = textoBuscado !== '' || filtroRol !== '' || filtroSucursal !== ''

  // Campo por campo, para que nada sensible que agregue la API llegue al archivo.
  // Sale lo que se ve: la vista elegida, con su búsqueda y filtros.
  function datosParaExportar(): DatosExportables {
    return {
      filas: usuariosVisibles.map((u) => [
        u.idUsuario, u.nombre, u.apellido, u.email, etiquetaRol(u.rol.nombre), textoSucursal(u),
        u.activo ? 'Activo' : 'Inactivo',
      ]),
      json: usuariosVisibles.map((u) => ({
        idUsuario: u.idUsuario,
        nombre: u.nombre,
        apellido: u.apellido,
        email: u.email,
        rol: u.rol.nombre,
        sucursal: u.sucursal ? { idSucursal: u.sucursal.idSucursal, nombre: u.sucursal.nombre } : null,
        activo: u.activo,
      })),
    }
  }

  const maxUsuarios = reglas?.maxUsuarios ?? null
  const topeAlcanzado = maxUsuarios !== null && usuarios.length >= maxUsuarios
  const acciones = esAdmin && !soloDueno && (
    <>
      <ExportarImportar
        entidad="usuarios"
        columnas={COLUMNAS_EXPORTAR}
        nombreArchivo={`usuarios_${hoyEnArgentina()}`}
        cantidad={usuariosVisibles.length}
        aclaracionCantidad={vista === 'archivados' || hayFiltros ? 'Los que se ven en la lista, con la búsqueda y los filtros.' : undefined}
        obtenerDatos={datosParaExportar}
        puedeImportar={esAdmin}
        onImportado={() => void cargarDatos()}
      />
      <button
        type="button"
        className={claseBotonAcento}
        onClick={abrirNuevo}
        // El servidor también lo valida; esto evita abrir un formulario que va a fallar.
        disabled={topeAlcanzado}
        title={topeAlcanzado ? `Llegaste al máximo de ${maxUsuarios} personas (contándote). Para sumar más, pasá a Equipo grande.` : undefined}
      >
        <Plus className="size-4" />
        Nuevo usuario
      </button>
    </>
  )
  const titulos = {
    titulo: 'Usuarios',
    descripcion: soloDueno
      ? 'Trabajás solo: esta es tu cuenta. Para sumar personas, pasá a Equipo chico desde Configuración.'
      : maxUsuarios !== null
        ? `Administrá las cuentas y roles del personal. ${usuarios.length} de ${maxUsuarios} personas, contándote a vos.`
        : 'Administrá las cuentas, roles y sucursales del personal.',
  }

  if (loading) {
    return (
      <main className="pagina flex flex-col gap-6">
        <EncabezadoGestion {...titulos} acciones={acciones} />
        <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando usuarios...</p>
      </main>
    )
  }

  return (
    <main className="pagina flex flex-col gap-6">
      <EncabezadoGestion
        {...titulos}
        acciones={acciones}
        vistas={!soloDueno && <nav aria-label="Estado de las cuentas" className="segmentado">
          {([
            { valor: 'activos', texto: 'Activos', href: '/usuarios', cantidad: usuarios.length },
            { valor: 'archivados', texto: 'Archivados', href: '/usuarios/archivados', cantidad: archivados.length },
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
        </nav>}
        // Filtra al escribir: la lista de personal es corta y llega completa.
        buscador={!soloDueno && <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar por nombre o email" etiqueta="Buscar usuario por nombre, apellido o email" />}
        filtros={!soloDueno && <>
          <div className="w-full sm:w-52">
            <Desplegable
              etiqueta="Rol"
              icono={ShieldCheck}
              opciones={[{ valor: '', texto: 'Todos los roles' }, ...roles.map((r) => ({ valor: String(r.idRol), texto: etiquetaRol(r.nombre) }))]}
              valor={filtroRol}
              onElegir={setFiltroRol}
              textoVacio="Todos los roles"
            />
          </div>
          {/* Con un solo local no hay nada que filtrar por sucursal. */}
          {!reglas?.unaSolaSucursal && (
            <div className="w-full sm:w-64">
              <Desplegable
                etiqueta="Sucursal"
                icono={Store}
                opciones={[
                  { valor: '', texto: 'Todas las sucursales' },
                  ...sucursales.map((s) => ({ valor: String(s.idSucursal), texto: nombreSucursal(s.nombre) })),
                  // El admin no tiene sucursal asignada: trabaja con todas.
                  { valor: 'todas', texto: 'Sin sucursal fija (admin)' },
                ]}
                valor={filtroSucursal}
                onElegir={setFiltroSucursal}
                textoVacio="Todas las sucursales"
              />
            </div>
          )}
          <div className="w-full sm:w-64">
            <Desplegable
              etiqueta="Orden"
              icono={ArrowUpDown}
              opciones={ORDENES}
              valor={orden}
              onElegir={setOrden}
              textoVacio="Ordenar por nombre"
            />
          </div>
        </>}
      />

      {passwordGenerada && (
        <div className="flex flex-col gap-3 rounded-3xl bg-warning-surface p-5 sm:flex-row sm:items-center">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-warning">
            <KeyRound className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-sm">{passwordGenerada.texto}</p>
            <p className="mt-1 font-mono text-lg font-bold tracking-wide">{passwordGenerada.password}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className={claseBotonSecundario}
              onClick={() => void navigator.clipboard?.writeText(passwordGenerada.password)}
            >
              <Copy className="size-4" />
              Copiar
            </button>
            <button
              type="button"
              aria-label="Cerrar aviso"
              className={`${claseBotonIcono} text-muted hover:bg-surface hover:text-text`}
              onClick={() => setPasswordGenerada(null)}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {error && !mostrarForm && (
        <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>
      )}

      <section className="flex flex-col gap-3">
        {/* Sin filtros el total ya está en la pestaña; con filtros se cuenta lo que coincide. */}
        {hayFiltros && (
          <p className="text-sm text-muted">
            <span className="font-medium text-text">{usuariosVisibles.length}</span>{' '}
            {usuariosVisibles.length === 1 ? 'usuario' : 'usuarios'}
          </p>
        )}

        {usuariosVisibles.length === 0 ? (
          vista === 'archivados' && !hayFiltros ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-10 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-bg">
                <RotateCcw className="size-5 text-muted" />
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="text-lg">No hay usuarios archivados</h2>
                <p className="max-w-md text-sm text-muted">Cuando desactivás una cuenta aparece acá, y la podés reactivar cuando quieras.</p>
              </div>
            </div>
          ) : (
            <p className="rounded-3xl bg-surface p-10 text-center text-muted">
              {hayFiltros ? 'No hay usuarios que coincidan con la búsqueda.' : 'No hay usuarios para mostrar.'}
            </p>
          )
        ) : (
          <div className="overflow-x-auto rounded-3xl bg-surface p-2 shadow-sm">
            <table className="w-full text-left text-sm max-sm:block sm:min-w-[44rem]">
              <thead className="max-sm:hidden">
                <tr className="text-xs text-muted">
                  <th className="w-20 px-4 py-3 font-medium" scope="col">Perfil</th>
                  <th className="px-4 py-3 font-medium">Usuario</th>
                  <th className="px-4 py-3 font-medium">Rol</th>
                  <th className="px-4 py-3 font-medium">Sucursal</th>
                  {esAdmin && <th className="px-4 py-3 text-right font-medium">Acciones</th>}
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {usuariosVisibles.map((u) => (
                  <tr
                    key={u.idUsuario}
                    className={`border-t border-bg transition-colors max-sm:grid max-sm:grid-cols-[auto_auto_1fr] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:p-3 max-sm:first:border-t-0 hover:bg-surface-muted/60 [html[data-tema=oscuro]_&]:hover:bg-bg/60 ${u.activo ? '' : 'text-muted'}`}
                  >
                    <td className="w-20 px-4 py-3 max-sm:row-span-3 max-sm:w-auto max-sm:self-start max-sm:p-0">
                      <div className="flex justify-start">
                        {u.fotoPerfilUrl ? (
                          // URL del bucket: no pasa por next/image.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={u.fotoPerfilUrl}
                            alt=""
                            className={`size-10 shrink-0 rounded-full object-cover ${u.activo ? '' : 'opacity-60'}`}
                          />
                        ) : (
                          <span
                            className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm ${u.activo ? 'bg-accent-soft text-accent' : 'bg-bg text-muted'}`}
                          >
                            {iniciales(u)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-sm:col-span-2 max-sm:min-w-0 max-sm:p-0">
                      <div className="w-full max-w-xs max-sm:max-w-none">
                        <p className="truncate font-medium">{u.nombre} {u.apellido}</p>
                        <p className="truncate text-xs text-muted">{u.email}</p>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-sm:p-0">
                      <span className="rounded-full bg-bg px-2.5 py-1 text-xs">{etiquetaRol(u.rol.nombre)}</span>
                    </td>
                    <td className="px-4 py-3 max-sm:min-w-0 max-sm:p-0">
                      {textoSucursal(u) ? (
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <Store className="size-4" />
                          {textoSucursal(u)}
                        </span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    {esAdmin && vista === 'archivados' && (
                      <td className="px-4 py-3 max-sm:col-span-2 max-sm:p-0">
                        <div className="flex items-center justify-end max-sm:justify-start gap-2">
                          <button
                            type="button"
                            onClick={() => reactivarUsuario(u)}
                            aria-label={`Reactivar ${u.nombre} ${u.apellido}`}
                            className={`${claseBotonSecundario} py-1.5`}
                          >
                            <RotateCcw className="size-4" />
                            Reactivar
                          </button>
                        </div>
                      </td>
                    )}
                    {esAdmin && vista === 'activos' && (
                      <td className="px-4 py-3 max-sm:col-span-2 max-sm:p-0">
                        <div className="flex items-center justify-end max-sm:justify-start gap-1">
                          <button
                            type="button"
                            onClick={() => abrirEditar(u)}
                            aria-label={`Editar ${u.nombre} ${u.apellido}`}
                            title="Editar"
                            className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                          >
                            <Pencil className="size-4" />
                          </button>
                          {u.idUsuario === idUsuarioSesion ? (
                            <Link href="/acceso/cambiar-contrasena" aria-label="Cambiar mi contraseña" title="Cambiar mi contraseña"
                              className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}>
                              <LockKeyhole className="size-4" aria-hidden="true" />
                            </Link>
                          ) : (
                            <button type="button" onClick={() => setConfirmarRestablecer(u)}
                              aria-label={`Restablecer contraseña de ${u.nombre} ${u.apellido}`} title="Restablecer contraseña"
                              className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}>
                              <KeyRound className="size-4" aria-hidden="true" />
                            </button>
                          )}
                          {!soloDueno && (
                            <button
                              type="button"
                              onClick={() => archivarUsuario(u)}
                              aria-label={`Archivar ${u.nombre} ${u.apellido}`}
                              title="Archivar"
                              className={`${claseBotonIcono} text-muted hover:bg-danger/10 hover:text-danger`}
                            >
                              <Power className="size-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {preguntando && (
        <ModalCambiosSinGuardar
          ocupado={false}
          onGuardar={() => {
            flushSync(() => setPreguntando(false))
            formulario.current?.requestSubmit()
          }}
          onDescartar={() => { setPreguntando(false); cerrarForm() }}
          onSeguir={() => setPreguntando(false)}
        />
      )}

      {mostrarForm && esAdmin && (
        // El scroll va en el fondo y no en el formulario: así la lista de un desplegable
        // puede salir del recuadro sin quedar recortada. `m-auto` centra sin cortar arriba.
        <div className="fixed inset-0 z-50 flex overflow-y-auto bg-overlay p-4">
          <form
            ref={formulario}
            onSubmit={handleSubmit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-formulario-usuario"
            className="m-auto flex w-full max-w-xl flex-col gap-5 rounded-3xl bg-surface p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="titulo-formulario-usuario" className="text-lg">
                  {editandoId !== null ? 'Editar usuario' : 'Nuevo usuario'}
                </h2>
                <p className="text-sm text-muted">
                  {editandoId !== null
                    ? `Usuario #${editandoId}`
                    : 'La contraseña se genera automáticamente al crearlo.'}
                </p>
              </div>
              <button type="button" onClick={intentarCerrar} aria-label="Cerrar"
                className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}>
                <X className="size-4" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="nombre" label="Nombre" icono={User}>
                <input id="nombre" name="nombre" value={form.nombre} onChange={handleChange} required maxLength={MAX_NOMBRE_USUARIO} className={claseCampo} />
              </Campo>
              <Campo id="apellido" label="Apellido" icono={User}>
                <input id="apellido" name="apellido" value={form.apellido} onChange={handleChange} required maxLength={MAX_NOMBRE_USUARIO} className={claseCampo} />
              </Campo>
              <Campo id="email" label="Email" icono={Mail} className="sm:col-span-2">
                <input id="email" name="email" type="email" value={form.email} onChange={handleChange} required maxLength={MAX_EMAIL} className={claseCampo} />
              </Campo>
              <Campo label="Rol">
                <Desplegable
                  etiqueta="Rol"
                  icono={ShieldCheck}
                  opciones={roles.map((r) => ({ valor: r.idRol, texto: etiquetaRol(r.nombre) }))}
                  valor={form.idRol}
                  onElegir={(idRol) => setForm({ ...form, idRol })}
                  textoVacio="Elegí un rol"
                />
              </Campo>
              <Campo label="Sucursal">
                {llevaSucursal ? (
                  <Desplegable
                    etiqueta="Sucursal"
                    icono={Store}
                    opciones={sucursales.map((s) => ({ valor: s.idSucursal, texto: nombreSucursal(s.nombre) }))}
                    valor={form.idSucursal}
                    onElegir={(idSucursal) => setForm({ ...form, idSucursal })}
                    textoVacio="Elegí una sucursal"
                  />
                ) : (
                  // Mismo alto que el desplegable, para que la fila no salte al cambiar de rol.
                  <p className="flex items-center gap-3 rounded-full border border-transparent bg-bg px-4 py-2 text-sm text-muted">
                    <Store className="size-4 shrink-0 text-accent" />
                    Todas las sucursales
                  </p>
                )}
              </Campo>
            </div>

            {usuarioEditado?.fotoPerfilPath && (
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  {usuarioEditado.fotoPerfilUrl && (
                    // URL del bucket: no pasa por next/image.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={usuarioEditado.fotoPerfilUrl} alt="Foto de perfil actual" className="size-12 shrink-0 rounded-full object-cover" />
                  )}
                  <p className="text-sm text-muted">Foto de perfil cargada por el usuario.</p>
                </div>
                <button
                  type="button"
                  onClick={() => quitarFotoPerfil(usuarioEditado)}
                  className={`${claseBotonSecundario} shrink-0 whitespace-nowrap text-danger hover:bg-danger/10`}
                >
                  <Trash2 className="size-4" />
                  Quitar foto
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>
            )}

            <div className={clasePieVentana}>
              <button type="button" onClick={intentarCerrar} className={`${claseBotonSecundario} ${claseBotonPie}`}>
                Cancelar
              </button>
              <button type="submit" className={`${claseBotonAcento} ${claseBotonPie}`}>
                {editandoId !== null ? 'Guardar cambios' : 'Crear usuario'}
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmarRestablecer && esAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="titulo-restablecer-contrasena"
            aria-describedby="detalle-restablecer-contrasena"
            className="flex w-full max-w-md flex-col gap-5 rounded-3xl bg-surface p-6 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-warning-surface text-warning">
                <KeyRound className="size-5" />
              </span>
              <div>
                <h2 id="titulo-restablecer-contrasena" className="text-lg">Restablecer contraseña</h2>
                <p id="detalle-restablecer-contrasena" className="mt-1 text-sm text-muted">
                  Se va a generar una contraseña temporal para {confirmarRestablecer.nombre} {confirmarRestablecer.apellido}.
                  La actual deja de funcionar y va a tener que cambiarla al ingresar.
                </p>
              </div>
            </div>
            <div className={clasePieVentana}>
              <button type="button" onClick={() => setConfirmarRestablecer(null)} className={`${claseBotonSecundario} ${claseBotonPie}`}>
                Cancelar
              </button>
              <button type="button" onClick={() => restablecerContrasena(confirmarRestablecer)} className={`${claseBotonAcento} ${claseBotonPie}`}>
                Restablecer contraseña
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

