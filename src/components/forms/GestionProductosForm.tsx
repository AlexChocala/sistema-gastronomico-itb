'use client'

import { MAX_NOMBRE_PRODUCTO, MAX_DESCRIPCION_PRODUCTO, MAX_PRECIO } from '@/lib/productos/productos-validacion'
import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import {
  ChevronLeft, ChevronRight, Clock, ArrowUpDown, Package, Pencil, Plus, Power, Store, UtensilsCrossed,
} from '@/components/icons'
import { IconoCategoria, iconoDeCategoria } from '@/components/icons/IconoCategoria'
import { CampoCombo } from '@/components/productos/CampoCombo'
import { ElegirParte } from '@/components/productos/ElegirParte'
import { errorDePartes, partesIniciales, partesParaGuardar, plantillaCombo, type FilaParte, type ProductoParaCombo } from '@/lib/combos/combos-formulario'
import type { GrupoDefinido } from '@/lib/combos/combos-reglas'
import { CampoVariaciones } from '@/components/productos/CampoVariaciones'
import { HistorialPreciosProducto } from '@/components/productos/HistorialPreciosProducto'
import { CrearCategoriaRapida } from '@/components/productos/CrearCategoriaRapida'
import { CampoFotoProducto } from '@/components/productos/CampoFotoProducto'
import { CrearExtraRapido } from '@/components/productos/CrearExtraRapido'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import { Aviso } from '@/components/ui/Aviso'
import { Desplegable } from '@/components/ui/Desplegable'
import { ORDENES_PRODUCTOS, type OrdenProductos } from '@/lib/productos/orden-productos'
import { Interruptor } from '@/components/ui/Interruptor'
import { Buscador } from '@/components/ui/Buscador'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { FiltroEstado, opcionesEstado, type Estado } from '@/components/ui/FiltroEstado'
import { FiltroSucursal } from '@/components/sucursal/FiltroSucursal'
import { claseBotonAcento, claseBotonIcono, claseBotonSecundario, claseCampo, clasePieVentana, claseBotonPie } from '@/components/ui/estilos-formulario'
import { ExportarImportar } from '@/components/ui/ExportarImportar'
import { ListaCasillas } from '@/components/ui/ListaCasillas'
import { Modal } from '@/components/ui/Modal'
import { SeccionResumen } from '@/components/ui/SeccionResumen'
import type { CategoriaCreada } from '@/lib/productos/categorias-api'
import { extrasDisponiblesDeEjemplo } from '@/lib/productos/extras-api'
import type { ExtraAsignado, ExtraDisponible } from '@/lib/productos/extras-tipos'
import {
  armarVariaciones, filaPrincipal, filasIniciales, filasParaCategoria,
  type FilaVariacion, type VariacionGuardada,
} from '@/lib/productos/variaciones-formulario'
import { ordenarVariaciones, variacionPrincipal } from '@/lib/productos/variacion-principal'
import { hoyEnArgentina } from '@/lib/reportes/fechas'
import { ajusteDeFoto, quitarImagen, subirImagen, validarImagen } from '@/lib/storage/imagenes-cliente'
import type { DatosExportables } from '@/lib/utils/exportar'
import type { RolNombre } from '@/types'

type Producto = {
  idProducto: number
  nombre: string
  descripcion: string | null
  precio: number
  activo: boolean
  disponibleEnSucursal?: boolean
  idCategoria: number
  categoria: { nombre: string; activa: boolean }
  // URL pública de la foto (Supabase Storage); null si no tiene.
  imagenUrl?: string | null
  sucursales: {
    idSucursal: number
    disponible: boolean
    pausadoLocal: boolean
    sucursal: { nombre: string }
  }[]
  // Opcional hasta que la API de productos devuelva los extras (ver extras-tipos.ts).
  extras?: ExtraAsignado[]
  // Las vigentes, de la más barata a la más cara.
  variaciones: VariacionGuardada[]
  // Partes si es un combo.
  gruposCombo?: GrupoDefinido[]
}

type Categoria = { idCategoria: number; nombre: string; nombresVariaciones: string[] }
type Sucursal = { idSucursal: number; nombre: string }
type RespuestaListado = {
  productos: Producto[]
  categorias: Categoria[]
  sucursales: Sucursal[]
  extras?: ExtraDisponible[]
  productosParaCombo?: ProductoParaCombo[]
  total: number
  pagina: number
  limite: number
}
type RespuestaError = { error?: string }
const OPCIONES_ESTADO = opcionesEstado()
const OPCIONES_DISPONIBILIDAD = opcionesEstado('Disponibles', 'No disponibles')

const formatoPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const claseMosaico =
  'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl border border-border bg-surface p-4 text-center text-sm transition-colors hover:border-accent hover:bg-accent-soft'

type FiltrosListado = { estado: Estado; busqueda: string; idCategoria: number | null; idSucursal: number | null; orden: OrdenProductos }

function parametrosDelListado(pagina: number, limite: number, filtros: FiltrosListado) {
  const parametros = new URLSearchParams({ pagina: String(pagina), limite: String(limite), estado: filtros.estado })
  if (filtros.busqueda) parametros.set('busqueda', filtros.busqueda)
  if (filtros.orden !== 'carta') parametros.set('orden', filtros.orden)
  if (filtros.idCategoria !== null) parametros.set('idCategoria', String(filtros.idCategoria))
  if (filtros.idSucursal !== null) parametros.set('idSucursal', String(filtros.idSucursal))
  return parametros
}

// La API devuelve hasta 100 productos por página.
const LIMITE_EXPORTAR = 100

const COLUMNAS_EXPORTAR = ['ID', 'Nombre', 'Descripción', 'Categoría', 'Precio', 'Estado', 'Sucursales']

const formularioVacio = {
  nombre: '',
  descripcion: '',
  precio: '',
  idCategoria: '',
  idSucursales: [] as string[],
  idExtras: [] as string[],
  variaciones: [] as FilaVariacion[],
  combo: [] as FilaParte[],
}

export function GestionProductosForm({ rol }: { rol: RolNombre }) {
  const puedeAdministrar = rol === 'admin'
  const [productos, setProductos] = useState<Producto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [sucursales, setSucursales] = useState<Sucursal[]>([])
  const [extras, setExtras] = useState<ExtraDisponible[]>([])
  const [productosParaCombo, setProductosParaCombo] = useState<ProductoParaCombo[]>([])
  // Mientras la API no devuelva `extras`, se muestran los de ejemplo y no se envían:
  // hoy la validación de productos rechaza campos desconocidos.
  const [extrasDeEjemplo, setExtrasDeEjemplo] = useState(false)
  const [formulario, setFormulario] = useState(formularioVacio)
  const [idEdicion, setIdEdicion] = useState<number | null>(null)
  // Un combo tiene su propia ventana: la de producto no muestra nada de combos.
  const [esCombo, setEsCombo] = useState(false)
  // La parte del combo cuya lista se está viendo en la misma ventana, tal como estaba al
  // abrirla: volver sin "Listo" la deja así.
  const [parteAntes, setParteAntes] = useState<FilaParte | null>(null)
  const [confirmandoVolver, setConfirmandoVolver] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const [productoHistorial, setProductoHistorial] = useState<{ idProducto: number; nombre: string } | null>(null)
  // Panel "Nueva categoría" abierto en el formulario: bloquea el resto hasta crearla.
  const [creandoCategoria, setCreandoCategoria] = useState(false)
  const bloqueadoPorCategoria = creandoCategoria || categorias.length === 0
  // Foto del producto: se sube o se quita recién al guardar (ver guardar()).
  const [fotoActual, setFotoActual] = useState<string | null>(null)
  const [fotoNueva, setFotoNueva] = useState<File | null>(null)
  const [quitarFoto, setQuitarFoto] = useState(false)
  const [errorFoto, setErrorFoto] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [busquedaAplicada, setBusquedaAplicada] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<Estado>('activos')
  const [filtroCategoria, setFiltroCategoria] = useState<number | null>(null)
  const [orden, setOrden] = useState<OrdenProductos>('carta')
  const [pagina, setPagina] = useState(1)
  const [limite, setLimite] = useState(20)
  const [total, setTotal] = useState(0)
  const [recarga, setRecarga] = useState(0)
  // Por defecto, productos de la sucursal activa. Solo el admin puede ver el catálogo
  // completo (incluye productos sin sucursal, para poder asignarles una).
  const { sucursal, puedeElegir } = useSucursalActiva()
  const [verTodasLasSucursales, setVerTodasLasSucursales] = useState(false)
  const idSucursalFiltro = puedeElegir && verTodasLasSucursales ? null : (sucursal?.idSucursal ?? null)

  const totalPaginas = Math.max(1, Math.ceil(total / limite))
  const extrasDeCategoria = extras.filter((extra) => String(extra.idCategoria) === formulario.idCategoria)
  const categoriaElegida = categorias.find((categoria) => String(categoria.idCategoria) === formulario.idCategoria)
  // Con variaciones elegidas, el precio sale de ellas y la carta muestra la principal.
  const principal = filaPrincipal(formulario.variaciones)

  const parteAbierta = formulario.combo.find((parte) => parte.id === parteAntes?.id)

  function cambiarParte(cambio: (parte: FilaParte) => FilaParte) {
    setFormulario((actual) => ({ ...actual, combo: actual.combo.map((parte) => (parte.id === parteAntes?.id ? cambio(parte) : parte)) }))
  }

  function abrirParte(parte: FilaParte) {
    setParteAntes(parte)
    setConfirmandoVolver(false)
  }

  // Al volver, la ventana queda a la altura de la parte que se estaba eligiendo.
  function volverAlCombo() {
    const id = parteAntes?.id
    setParteAntes(null)
    setConfirmandoVolver(false)
    requestAnimationFrame(() => document.getElementById(`parte-${id}`)?.scrollIntoView({ block: 'center' }))
  }

  // Si cambió algo, volver pide confirmación.
  function pedirVolver() {
    if (confirmandoVolver) setConfirmandoVolver(false)
    else if (JSON.stringify(parteAbierta) !== JSON.stringify(parteAntes)) setConfirmandoVolver(true)
    else volverAlCombo()
  }

  function volverSinGuardar() {
    if (parteAntes) cambiarParte(() => parteAntes)
    volverAlCombo()
  }

  // En algo nuevo se pregunta primero la categoría; el resto aparece después.
  const eligiendoCategoria = idEdicion === null && !formulario.idCategoria

  // Extras y sucursales van resumidos; se abre una sección por vez.
  const [seccionAbierta, setSeccionAbierta] = useState<'extras' | 'sucursales' | null>(null)
  const extrasElegidos = extrasDeCategoria.filter((extra) => formulario.idExtras.includes(String(extra.idExtra))).length
  const resumenExtras = extrasDeCategoria.length === 0
    ? 'Todavía no hay extras en esta categoría'
    : extrasElegidos === 0
      ? 'Ninguno'
      : extrasElegidos === extrasDeCategoria.length
        ? `Todos (${extrasElegidos})`
        : `${extrasElegidos} de ${extrasDeCategoria.length}`
  const sucursalesElegidas = sucursales.filter((otra) => formulario.idSucursales.includes(String(otra.idSucursal)))
  const resumenSucursales = sucursalesElegidas.length === 0
    ? 'Elegí al menos una sucursal'
    : sucursales.length > 1 && sucursalesElegidas.length === sucursales.length
      ? `Todas las sucursales (${sucursales.length})`
      : sucursalesElegidas.map((otra) => otra.nombre).join(', ')

  function alternarSeccion(seccion: 'extras' | 'sucursales') {
    setSeccionAbierta((actual) => (actual === seccion ? null : seccion))
  }

  useEffect(() => {
    let paginaActiva = true

    async function cargarListado() {
      setCargando(true)
      setError('')
      try {
        const parametros = parametrosDelListado(pagina, limite, {
          estado: filtroEstado, busqueda: busquedaAplicada, idCategoria: filtroCategoria, idSucursal: idSucursalFiltro, orden,
        })

        const respuesta = await fetch(`/api/productos/gestion?${parametros}`, { cache: 'no-store' })
        const datos = await respuesta.json() as RespuestaListado & RespuestaError
        if (!respuesta.ok) throw new Error(datos.error || 'No se pudieron cargar los productos.')
        if (paginaActiva) {
          setProductos(datos.productos)
          setCategorias(datos.categorias)
          setSucursales(datos.sucursales)
          setProductosParaCombo(datos.productosParaCombo ?? [])
          setExtras(datos.extras ?? extrasDisponiblesDeEjemplo())
          setExtrasDeEjemplo(datos.extras === undefined)
          setTotal(datos.total)
          setLimite(datos.limite)
          const ultimaPagina = Math.max(1, Math.ceil(datos.total / datos.limite))
          if (pagina > ultimaPagina) setPagina(ultimaPagina)
        }
      } catch (errorDesconocido) {
        if (paginaActiva) {
          setError(
            errorDesconocido instanceof Error
              ? errorDesconocido.message
              : 'No se pudieron cargar los productos.',
          )
        }
      } finally {
        if (paginaActiva) setCargando(false)
      }
    }

    void cargarListado()
    return () => {
      paginaActiva = false
    }
  }, [busquedaAplicada, filtroCategoria, filtroEstado, idSucursalFiltro, limite, orden, pagina, recarga])

  function buscar() {
    const nuevaBusqueda = busqueda.trim()
    setPagina(1)
    setBusquedaAplicada(nuevaBusqueda)
    if (pagina === 1 && nuevaBusqueda === busquedaAplicada) {
      setRecarga((actual) => actual + 1)
    }
  }

  function cambiarFiltroEstado(estado: Estado) {
    setPagina(1)
    setFiltroEstado(estado)
  }

  function cambiarFiltroCategoria(idCategoria: number | null) {
    setPagina(1)
    setFiltroCategoria(idCategoria)
  }

  function cambiarCampo(campo: 'nombre' | 'descripcion' | 'precio', valor: string) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }))
  }

  // Cada categoría tiene sus extras y sus variaciones: al cambiarla se habilitan todos los
  // de la nueva (lo más común) y se desmarcan las excepciones.
  // `nombres` se pasa cuando la categoría se acaba de crear y todavía no está en `categorias`.
  // En un combo no hay tamaños propios y, mientras no se haya elegido ningún producto,
  // las partes propuestas siguen a la categoría.
  function cambiarCategoria(idCategoria: string, creada?: CategoriaCreada, combo = esCombo) {
    const categoria = creada ?? categorias.find((otra) => String(otra.idCategoria) === idCategoria)
    const proponer = combo && categoria
      ? plantillaCombo(categoria, creada ? [...categorias, creada] : categorias)
      : null
    setFormulario((actual) => ({
      ...actual,
      idCategoria,
      idExtras: extras.filter((extra) => String(extra.idCategoria) === idCategoria).map((extra) => String(extra.idExtra)),
      variaciones: combo ? [] : filasParaCategoria(categoria?.nombresVariaciones ?? [], actual.variaciones),
      combo: proponer && actual.combo.every((parte) => parte.productos.length === 0 && !parte.cliente?.permitidos) ? proponer : actual.combo,
    }))
  }

  // Creada desde el formulario (CrearCategoriaRapida): se suma a la lista y queda elegida.
  function agregarCategoriaCreada(categoria: CategoriaCreada) {
    setCategorias((actuales) => [...actuales, categoria])
    cambiarCategoria(String(categoria.idCategoria), categoria)
    setCreandoCategoria(false)
  }

  // Creado desde el formulario (CrearExtraRapido): se suma a los de la categoría y queda tildado.
  function agregarExtraCreado(extra: ExtraDisponible) {
    setExtras((actuales) => [...actuales, extra])
    setFormulario((actual) => ({ ...actual, idExtras: [...actual.idExtras, String(extra.idExtra)] }))
  }

  function reiniciarFoto(actual: string | null) {
    setFotoActual(actual)
    setFotoNueva(null)
    setQuitarFoto(false)
    setErrorFoto('')
  }

  // Se valida al elegir (tipo y tamaño) para avisar al toque; el servidor vuelve a validar.
  function elegirFoto(archivo: File) {
    const invalida = validarImagen(archivo)
    setErrorFoto(invalida ?? '')
    if (invalida) return
    setFotoNueva(archivo)
    setQuitarFoto(false)
  }

  // Quitar una foto recién elegida vuelve a la guardada; quitar la guardada la marca para borrar.
  function quitarFotoElegida() {
    setErrorFoto('')
    if (fotoNueva) setFotoNueva(null)
    else setQuitarFoto(true)
  }

  function cerrarFormulario() {
    setParteAntes(null)
    setFormulario(formularioVacio)
    setIdEdicion(null)
    setCreandoCategoria(false)
    reiniciarFoto(null)
    setMostrarFormulario(false)
  }

  // Un producto nuevo arranca disponible en la sucursal en la que se está trabajando y, si
  // el listado está filtrado por una categoría, con esa categoría ya elegida.
  function abrirNuevo(combo: boolean) {
    if (!puedeAdministrar) return
    setEsCombo(combo)
    const enSucursalActiva = sucursales.some((otra) => otra.idSucursal === sucursal?.idSucursal)
    setFormulario({ ...formularioVacio, idSucursales: enSucursalActiva && sucursal ? [String(sucursal.idSucursal)] : [] })
    if (filtroCategoria !== null) cambiarCategoria(String(filtroCategoria), undefined, combo)
    setSeccionAbierta(null)
    setIdEdicion(null)
    setMensaje('')
    setError('')
    setCreandoCategoria(false)
    reiniciarFoto(null)
    setMostrarFormulario(true)
  }

  function cargarParaEditar(producto: Producto) {
    if (!puedeAdministrar) return
    setSeccionAbierta(null)
    setIdEdicion(producto.idProducto)
    const combo = (producto.gruposCombo?.length ?? 0) > 0
    setEsCombo(combo)
    setFormulario({
      nombre: producto.nombre,
      descripcion: producto.descripcion ?? '',
      precio: String(producto.precio),
      idCategoria: String(producto.idCategoria),
      idSucursales: producto.sucursales.map((sucursal) => String(sucursal.idSucursal)),
      idExtras: (producto.extras ?? []).map((extra) => String(extra.idExtra)),
      // Un combo sin tamaños propios no muestra los de la categoría.
      variaciones: combo && producto.variaciones.length === 0 ? [] : filasIniciales(
        categorias.find((categoria) => categoria.idCategoria === producto.idCategoria)?.nombresVariaciones ?? [],
        producto,
      ),
      combo: partesIniciales(producto.gruposCombo, productosParaCombo),
    })
    setMensaje('')
    setError('')
    setCreandoCategoria(false)
    reiniciarFoto(producto.imagenUrl ?? null)
    setMostrarFormulario(true)
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (!puedeAdministrar) return
    if (!formulario.idCategoria) {
      setError('Elegí una categoría para el producto.')
      return
    }
    const faltaEnCombo = esCombo ? errorDePartes(formulario.combo, productosParaCombo) : null
    if (faltaEnCombo) {
      setError(faltaEnCombo)
      return
    }
    if (formulario.idSucursales.length === 0) {
      setSeccionAbierta('sucursales')
      setError('Elegí al menos una sucursal para el producto.')
      return
    }
    const resultadoVariaciones = armarVariaciones(formulario.variaciones)
    if ('error' in resultadoVariaciones) {
      setError(resultadoVariaciones.error)
      return
    }
    setCargando(true)
    setMensaje('')
    setError('')

    try {
      const respuesta = await fetch(
        idEdicion === null ? '/api/productos/gestion' : `/api/productos/gestion/${idEdicion}`,
        {
          method: idEdicion === null ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: formulario.nombre,
            descripcion: formulario.descripcion,
            // Con variaciones, el precio del producto es el de la más barata.
            precio: resultadoVariaciones.precio ?? Number(formulario.precio),
            idCategoria: Number(formulario.idCategoria),
            idSucursales: formulario.idSucursales.map(Number),
            ...(extrasDeEjemplo ? {} : { idExtras: formulario.idExtras.map(Number) }),
            variaciones: resultadoVariaciones.variaciones,
            combo: partesParaGuardar(formulario.combo, productosParaCombo),
          }),
        },
      )
      const datos = await respuesta.json() as RespuestaError & { producto?: { idProducto: number } }
      if (!respuesta.ok) throw new Error(datos.error || 'No se pudo guardar el producto.')

      // La foto va después: necesita el id (en un producto nuevo recién existe ahora). Si
      // falla, el producto ya quedó guardado y se avisa para reintentar desde Editar.
      const idProducto = idEdicion ?? datos.producto?.idProducto
      let avisoFoto = ''
      if (idProducto && (fotoNueva || (quitarFoto && fotoActual))) {
        const endpoint = `/api/productos/gestion/${idProducto}/imagen`
        try {
          if (fotoNueva) await subirImagen(endpoint, fotoNueva)
          else await quitarImagen(endpoint)
        } catch (errorFotoDesconocido) {
          const detalle = errorFotoDesconocido instanceof Error ? errorFotoDesconocido.message : ''
          avisoFoto = `El producto se guardó, pero no la foto. ${detalle} Probá de nuevo desde Editar.`
        }
      }

      const que = esCombo ? 'Combo' : 'Producto'
      setMensaje(idEdicion === null ? `${que} creado.` : `${que} actualizado.`)
      if (avisoFoto) setError(avisoFoto)
      cerrarFormulario()
      setRecarga((actual) => actual + 1)
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo guardar el producto.')
    } finally {
      setCargando(false)
    }
  }

  function estadoParaExportar(producto: Producto) {
    if (puedeAdministrar) return producto.activo ? 'Activo' : 'Inactivo'
    if (!producto.activo) return 'Inactivo global'
    if (!producto.categoria.activa) return 'Categoría inactiva'
    if (producto.sucursales[0]?.pausadoLocal) return 'Pausado en esta sucursal'
    return producto.disponibleEnSucursal ? 'Disponible' : 'Combo sin opciones disponibles'
  }

  // Todas las páginas con los filtros que están elegidos, no solo la que se ve.
  async function obtenerProductosParaExportar(): Promise<DatosExportables> {
    const filtros = { estado: filtroEstado, busqueda: busquedaAplicada, idCategoria: filtroCategoria, idSucursal: idSucursalFiltro, orden }
    const todos: Producto[] = []
    for (let paginaPedida = 1; ; paginaPedida++) {
      const respuesta = await fetch(`/api/productos/gestion?${parametrosDelListado(paginaPedida, LIMITE_EXPORTAR, filtros)}`, { cache: 'no-store' })
      const datos = await respuesta.json() as RespuestaListado & RespuestaError
      if (!respuesta.ok) throw new Error(datos.error || 'No se pudieron cargar los productos.')
      todos.push(...datos.productos)
      if (todos.length >= datos.total || datos.productos.length === 0) break
    }

    return {
      filas: todos.map((p) => [
        p.idProducto, p.nombre, p.descripcion ?? '', p.categoria.nombre, p.precio, estadoParaExportar(p),
        p.sucursales.map((s) => s.sucursal.nombre).join(', '),
      ]),
      json: todos.map((p) => ({
        idProducto: p.idProducto,
        nombre: p.nombre,
        descripcion: p.descripcion,
        precio: p.precio,
        activo: p.activo,
        categoria: p.categoria.nombre,
        sucursales: p.sucursales.map((s) => ({ idSucursal: s.idSucursal, nombre: s.sucursal.nombre, disponible: s.disponible, pausadoLocal: s.pausadoLocal })),
      })),
    }
  }

  async function cambiarEstado(producto: Producto) {
    if (!puedeAdministrar) return
    setCargando(true)
    setMensaje('')
    setError('')

    try {
      const respuesta = await fetch(`/api/productos/gestion/${producto.idProducto}`, {
        method: producto.activo ? 'DELETE' : 'PATCH',
        headers: producto.activo ? undefined : { 'Content-Type': 'application/json' },
        body: producto.activo ? undefined : JSON.stringify({ activo: true }),
      })
      const datos = await respuesta.json() as RespuestaError
      if (!respuesta.ok) throw new Error(datos.error || 'No se pudo cambiar el estado del producto.')
      setMensaje(producto.activo ? 'Producto desactivado.' : 'Producto activado.')
      setRecarga((actual) => actual + 1)
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo cambiar el estado.')
    } finally {
      setCargando(false)
    }
  }

  async function cambiarDisponibilidad(producto: Producto) {
    const asignacion = producto.sucursales[0]
    if (puedeAdministrar || !asignacion || !producto.categoria.activa) return
    setCargando(true)
    setMensaje('')
    setError('')
    try {
      const respuesta = await fetch(`/api/productos/gestion/${producto.idProducto}/disponibilidad`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        // Dado de baja o pausado: el interruptor apagado siempre pide activarlo.
        body: JSON.stringify({ disponible: !producto.activo || asignacion.pausadoLocal }),
      })
      const datos = await respuesta.json() as RespuestaError & { mensaje?: string }
      if (!respuesta.ok) throw new Error(datos.error || 'No se pudo cambiar la disponibilidad del producto.')
      setMensaje(datos.mensaje ?? 'Disponibilidad actualizada en tu sucursal.')
      setRecarga((actual) => actual + 1)
    } catch (errorDesconocido) {
      setError(errorDesconocido instanceof Error ? errorDesconocido.message : 'No se pudo cambiar la disponibilidad.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoGestion
        titulo="Productos"
        descripcion={puedeAdministrar ? 'Lo que se vende en tu menú.' : 'Habilitá o pausá los productos de tu sucursal.'}
        acciones={<>
          {/* Importar es solo del admin: un supervisor podría cargar datos masivos por error. */}
          <ExportarImportar
            entidad="productos"
            columnas={COLUMNAS_EXPORTAR}
            nombreArchivo={`productos_${hoyEnArgentina()}`}
            cantidad={total}
            aclaracionCantidad="Con los filtros que tenés aplicados."
            obtenerDatos={obtenerProductosParaExportar}
            puedeImportar={rol === 'admin'}
            onImportado={() => setRecarga((actual) => actual + 1)}
          />
          {puedeAdministrar && (
            <>
              <button type="button" className={claseBotonSecundario} onClick={() => abrirNuevo(true)} disabled={cargando}>
                <Plus className="size-4" />
                Nuevo combo
              </button>
              <button type="button" className={claseBotonAcento} onClick={() => abrirNuevo(false)} disabled={cargando}>
                <Plus className="size-4" />
                Nuevo producto
              </button>
            </>
          )}
        </>}
        buscador={<Buscador valor={busqueda} onCambiar={setBusqueda} onBuscar={buscar}
          placeholder="Buscar producto y Enter" etiqueta="Buscar producto por nombre o descripción" />}
        filtros={<>
          {puedeAdministrar && puedeElegir && sucursal && (
            <FiltroSucursal nombre={sucursal.nombre} todas={verTodasLasSucursales}
              onCambiar={(todas) => {
                setPagina(1)
                setVerTodasLasSucursales(todas)
              }} />
          )}
          <FiltroEstado valor={filtroEstado} onElegir={cambiarFiltroEstado}
            opciones={puedeAdministrar ? OPCIONES_ESTADO : OPCIONES_DISPONIBILIDAD} />
          <div className="w-full sm:w-64">
            <Desplegable<OrdenProductos>
              etiqueta="Orden"
              icono={ArrowUpDown}
              opciones={[...ORDENES_PRODUCTOS]}
              valor={orden}
              onElegir={(elegido) => {
                setPagina(1)
                setOrden(elegido)
              }}
              textoVacio="Ordenar"
            />
          </div>
        </>}
      >
        <div className="fila-filtros">
          <button type="button" onClick={() => cambiarFiltroCategoria(null)}
            aria-pressed={filtroCategoria === null} className="filtro-item">
            Todas
          </button>
          {categorias.map((categoria) => (
            <button
              key={categoria.idCategoria}
              type="button"
              onClick={() => cambiarFiltroCategoria(categoria.idCategoria)}
              aria-pressed={filtroCategoria === categoria.idCategoria}
              className="filtro-item"
            >
              {categoria.nombre}
            </button>
          ))}
        </div>
      </EncabezadoGestion>

      <section className="flex flex-col gap-4" aria-live="polite" aria-busy={cargando}>
        {/* Cuántos resultados hay con los filtros elegidos, justo arriba de las tarjetas. */}
        {productos.length > 0 && (
          <p className="text-sm text-muted">
            <span className="font-medium text-text">{total}</span> {total === 1 ? 'producto' : 'productos'}
          </p>
        )}
        {mensaje && (
          <p className="rounded-2xl bg-success/10 px-4 py-3 text-sm text-success">{mensaje}</p>
        )}
        {error && !mostrarFormulario && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>
        )}
        {cargando && productos.length === 0 && (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando productos...</p>
        )}
        {/* Local recién empezado: sin categorías no hay productos. Se lo guía, sin cara de error. */}
        {!cargando && productos.length === 0 && !error && categorias.length === 0 && puedeAdministrar && (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-10 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-accent-soft">
              <Package className="size-6 text-accent" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg">Empezá armando tu carta</h2>
              <p className="max-w-md text-sm text-muted">
                Creá las categorías de tu menú (Hamburguesas, Pizzas, Bebidas…) y después cargá tus productos.
              </p>
            </div>
            <Link href="/productos/categorias" className={claseBotonAcento}>
              <Plus className="size-4" />
              Crear categorías
            </Link>
          </div>
        )}
        {!cargando && productos.length === 0 && !error && (categorias.length > 0 || !puedeAdministrar) && (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">
            No hay productos que coincidan con los filtros.
          </p>
        )}

        <div className="grid-cards [--card-min:15rem]">
          {productos.map((producto) => {
            // Igual que en la carta: el precio de la variación principal (si tiene).
            const nombresCategoria = categorias.find((categoria) => categoria.idCategoria === producto.idCategoria)?.nombresVariaciones ?? []
            const principalProducto = variacionPrincipal(producto.variaciones, nombresCategoria)
            const pausadoLocal = producto.sucursales[0]?.pausadoLocal ?? false
            const disponibleLocal = producto.disponibleEnSucursal ?? false
            const puedeCambiarDisponibilidad = producto.categoria.activa
            const sucursalesPausadas = producto.sucursales.filter((asignacion) => asignacion.pausadoLocal).length
            // Fuera de venta se apaga solo la foto: los textos y el historial siguen siendo legibles y usables.
            const fotoApagada = (puedeAdministrar ? producto.activo : disponibleLocal) ? '' : 'opacity-50 grayscale'
            return (
              <article
                key={producto.idProducto}
                // Misma forma que la tarjeta de Caja. Con subgrid, las tarjetas de una fila comparten
                // los renglones: nombres, descripciones, precios y controles quedan a la misma altura.
                className="panel-card row-span-5 grid grid-rows-subgrid justify-items-center gap-y-2 text-center transition-shadow hover:shadow-md"
              >
                <div className="relative flex w-full justify-center">
                  {producto.imagenUrl ? (
                    // URL del bucket: no pasa por next/image.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={producto.imagenUrl} alt="" loading="lazy" decoding="async"
                      className={`size-24 shrink-0 rounded-2xl ${ajusteDeFoto(producto.imagenUrl)} ${fotoApagada}`} />
                  ) : (
                    <span className={`flex size-24 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent ${fotoApagada}`}>
                      <IconoCategoria categoria={producto.categoria.nombre} className="size-10" strokeWidth={1.5} />
                    </span>
                  )}
                  {/* Solo lo que se sale de lo normal: si todos dicen "Activo", la etiqueta no informa.
                      El supervisor ve el estado abajo, junto al interruptor. */}
                  {puedeAdministrar && (!producto.activo || sucursalesPausadas > 0) && (
                    <span className={`chip absolute top-0 left-0 bg-bg ${producto.activo ? 'text-warning' : 'text-muted'}`}>
                      {!producto.activo ? 'Inactivo' : `Pausado en ${sucursalesPausadas}`}
                    </span>
                  )}
                </div>

                {/* Nombre y categoría van juntos: con un nombre corto, el aire queda debajo y no entre ellos. */}
                <div className="mt-1 flex flex-col gap-1 self-start">
                  <h3 className="text-base leading-snug font-semibold">{producto.nombre}</h3>
                  <p className="text-xs tracking-wide text-muted uppercase">
                    {producto.categoria.nombre}
                    {(producto.gruposCombo?.length ?? 0) > 0 && <span className="text-accent"> · Combo</span>}
                  </p>
                </div>
                <p className="line-clamp-1 self-start text-xs break-all text-muted">{producto.descripcion || 'Sin descripción.'}</p>

                <div className="flex w-full min-w-0 flex-col items-center self-start">
                  <span className="text-xl font-bold whitespace-nowrap">
                    {formatoPrecio.format(producto.precio + (principalProducto?.precioAdicional ?? 0))}
                  </span>
                  {producto.variaciones.length > 0 && (
                    <span className="max-w-full text-xs text-muted">
                      {ordenarVariaciones(producto.variaciones, nombresCategoria).map((variacion) => variacion.nombre).join(' · ')}
                    </span>
                  )}
                  {/* Solo el admin con varias sucursales: el supervisor ya ve la suya arriba. */}
                  {puedeAdministrar && sucursales.length > 1 && (
                    <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted"
                      title={producto.sucursales.map((sucursal) => sucursal.sucursal.nombre).join(', ')}>
                      <Store className="size-3.5 shrink-0" />
                      {producto.sucursales.length === 0
                        ? 'Sin sucursales disponibles'
                        : producto.sucursales.length >= sucursales.length
                          ? 'Todas las sucursales'
                          : `En ${producto.sucursales.length} de ${sucursales.length} sucursales`}
                    </span>
                  )}
                </div>

                <div className={`flex w-full items-center gap-2 border-t border-border pt-3 ${puedeAdministrar ? 'justify-center' : 'justify-between'}`}>
                  {!puedeAdministrar && (
                    <label className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 text-left text-base sm:min-h-9 sm:gap-2 sm:text-sm">
                      <Interruptor
                        activo={disponibleLocal}
                        deshabilitado={cargando || !puedeCambiarDisponibilidad}
                        etiqueta={`${producto.nombre} disponible en esta sucursal`}
                        onCambiar={() => void cambiarDisponibilidad(producto)}
                      />
                      <span>
                        {!producto.categoria.activa || !producto.activo
                          ? 'Inactivo'
                          : pausadoLocal ? 'Pausado' : disponibleLocal ? 'Disponible' : 'Sin opciones'}
                      </span>
                    </label>
                  )}
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setProductoHistorial({ idProducto: producto.idProducto, nombre: producto.nombre })}
                      aria-label={`Historial de precios de ${producto.nombre}`}
                      title="Historial de precios"
                      className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                    >
                      <Clock className="size-4" aria-hidden="true" />
                    </button>
                    {puedeAdministrar && (
                      <>
                        <button
                          type="button"
                          onClick={() => cargarParaEditar(producto)}
                          disabled={cargando}
                          aria-label={`Editar ${producto.nombre}`}
                          title="Editar"
                          className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void cambiarEstado(producto)}
                          disabled={cargando}
                          aria-label={`${producto.activo ? 'Desactivar' : 'Activar'} ${producto.nombre}`}
                          title={producto.activo ? 'Desactivar en todas las sucursales' : 'Activar producto'}
                          className={`${claseBotonIcono} ${producto.activo ? 'text-muted hover:bg-danger/10 hover:text-danger' : 'text-success hover:bg-success/10'}`}
                        >
                          <Power className="size-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {totalPaginas > 1 && (
          <nav aria-label="Paginación" className="flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={cargando || pagina <= 1}
              onClick={() => setPagina((actual) => Math.max(1, actual - 1))}
              aria-label="Página anterior"
              className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface shadow-sm transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-text"
            >
              <ChevronLeft className="size-4" />
            </button>
            <p className="text-sm text-muted">
              Página <span className="text-text">{pagina}</span> de {totalPaginas}
            </p>
            <button
              type="button"
              disabled={cargando || pagina >= totalPaginas}
              onClick={() => setPagina((actual) => Math.min(totalPaginas, actual + 1))}
              aria-label="Página siguiente"
              className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface shadow-sm transition-colors hover:text-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:text-text"
            >
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </section>

      {productoHistorial && <HistorialPreciosProducto key={productoHistorial.idProducto} producto={productoHistorial} onCerrar={() => setProductoHistorial(null)} />}

      {puedeAdministrar && mostrarFormulario && (
        <Modal
          titulo={parteAbierta ? parteAbierta.nombre : `${idEdicion === null ? 'Nuevo' : 'Editar'} ${esCombo ? 'combo' : 'producto'}`}
          subtitulo={parteAbierta ? '¿Qué lleva el combo?' : idEdicion !== null ? `Producto #${idEdicion}` : esCombo ? 'Armalo en pocos toques.' : 'Cargá los datos del producto.'}
          // Mientras se elige una parte, "Listo" la deja y la flecha vuelve sin guardar.
          onCerrar={parteAbierta ? volverAlCombo : cerrarFormulario}
          huella={JSON.stringify([formulario, fotoNueva?.name, quitarFoto])}
          onVolver={parteAbierta ? pedirVolver : undefined}
          pie={parteAbierta && confirmandoVolver ? (
            <div role="alertdialog" aria-label="Volver sin guardar" className="flex flex-col gap-3">
              <p className="text-sm">¿Volver sin guardar? Se pierde lo que elegiste en {parteAbierta.nombre}.</p>
              <div className={clasePieVentana}>
                <button type="button" onClick={() => setConfirmandoVolver(false)} className={`${claseBotonSecundario} ${claseBotonPie}`}>
                  Seguir eligiendo
                </button>
                <button type="button" onClick={volverSinGuardar} className={`cursor-pointer rounded-full bg-danger text-sm text-on-danger hover:opacity-90 ${claseBotonPie}`}>
                  Volver sin guardar
                </button>
              </div>
            </div>
          ) : undefined}
          onGuardar={parteAbierta ? undefined : guardar}
          textoGuardar={idEdicion !== null ? 'Guardar cambios' : esCombo ? 'Crear combo' : 'Crear producto'}
          ocupado={cargando}
          guardarDeshabilitado={bloqueadoPorCategoria || eligiendoCategoria || sucursales.length === 0}
          error={error}
        >
          {parteAbierta && (
            <ElegirParte
              key={parteAbierta.id}
              parte={parteAbierta}
              categoria={categorias.find((categoria) => categoria.idCategoria === parteAbierta.origen)}
              productos={productosParaCombo.filter((producto) => producto.idProducto !== idEdicion)}
              idSucursales={formulario.idSucursales.map(Number)}
              onCambiar={cambiarParte}
              onProductoCreado={(producto) => {
                setProductosParaCombo((actuales) => [...actuales, producto])
                setRecarga((actual) => actual + 1)
              }}
            />
          )}

          {/* Se oculta, sin desmontarse, para no perder nada de lo cargado. */}
          <div className={parteAbierta ? 'hidden' : 'contents'}>
          {/* En el orden en que se piensa: la categoría define el precio (variaciones) y los
              extras. Una vez elegida ocupa una sola línea. */}
          <div className="flex flex-col gap-2">
            <span className="text-sm">{eligiendoCategoria ? (esCombo ? '¿De qué es el combo?' : '¿Qué vas a cargar?') : 'Categoría'}</span>
            {categorias.length === 0 ? (
              <CrearCategoriaRapida nombresExistentes={[]} onCreada={agregarCategoriaCreada} />
            ) : creandoCategoria ? (
              <CrearCategoriaRapida
                nombresExistentes={categorias.map((categoria) => categoria.nombre)}
                onCreada={agregarCategoriaCreada}
                onCancelar={() => setCreandoCategoria(false)}
              />
            ) : eligiendoCategoria ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {categorias.map((categoria) => (
                  <button key={categoria.idCategoria} type="button" onClick={() => cambiarCategoria(String(categoria.idCategoria))}
                    className={claseMosaico}>
                    <IconoCategoria categoria={categoria.nombre} className="size-7 text-accent" strokeWidth={1.5} />
                    {categoria.nombre}
                  </button>
                ))}
                <button type="button" onClick={() => setCreandoCategoria(true)} className={`${claseMosaico} border-dashed text-accent`}>
                  <Plus className="size-7" strokeWidth={1.5} />
                  Nueva categoría
                </button>
              </div>
            ) : (
              <>
                <Desplegable
                  etiqueta="Categoría"
                  icono={UtensilsCrossed}
                  opciones={categorias.map((categoria) => ({
                    valor: String(categoria.idCategoria),
                    texto: categoria.nombre,
                    icono: iconoDeCategoria(categoria.nombre),
                  }))}
                  valor={formulario.idCategoria || null}
                  onElegir={cambiarCategoria}
                  textoVacio="Elegí una categoría"
                  deshabilitado={cargando}
                  accion={{ texto: 'Nueva categoría', onElegir: () => setCreandoCategoria(true) }}
                />
                {/* Se avisa antes: al cambiarla se pierde lo elegido de la categoría anterior. */}
                {idEdicion !== null && (
                  <p className="text-xs text-muted">Si la cambiás, se reemplazan los extras y las variaciones.</p>
                )}
              </>
            )}
          </div>

          {/* Mientras se crea una categoría el resto se ve pero no se puede tocar: todavía no
              hay categoría elegida, y sus variaciones y extras aparecen recién al crearla. */}
          <div inert={bloqueadoPorCategoria} aria-hidden={bloqueadoPorCategoria} hidden={eligiendoCategoria}
            className={`${eligiendoCategoria ? 'hidden' : 'flex'} flex-col gap-5 transition-opacity motion-reduce:transition-none ${bloqueadoPorCategoria ? 'opacity-40 select-none' : ''}`}>
            <div className="flex flex-col gap-2">
              <label htmlFor="nombre" className="text-sm">Nombre</label>
              <input id="nombre" value={formulario.nombre} className={claseCampo}
                placeholder={esCombo && categoriaElegida ? `Ej: Combo ${categoriaElegida.nombre.toLowerCase()}` : undefined}
                onChange={(evento) => cambiarCampo('nombre', evento.target.value)} maxLength={MAX_NOMBRE_PRODUCTO} disabled={cargando} required />
            </div>

            {!categoriaElegida || creandoCategoria ? (
              <p className="rounded-2xl bg-bg px-4 py-3 text-sm text-muted">
                {creandoCategoria
                  ? 'Al crear la categoría vas a cargar acá el precio.'
                  : 'Elegí una categoría para cargar el precio.'}
              </p>
            ) : (
              // El bloque gris aparece solo cuando hay variaciones que agrupar.
              <div className={`flex flex-col gap-2 ${formulario.variaciones.length > 0 ? 'rounded-2xl bg-bg p-4' : ''}`}>
                <div className="flex items-baseline justify-between gap-3">
                  {principal ? (
                    <span className="text-sm">Precio</span>
                  ) : (
                    <label htmlFor="precio" className="text-sm">Precio</label>
                  )}
                  {principal && (
                    <p className="text-xs text-muted">
                      En la carta:{' '}
                      <span className="text-text">
                        {principal.nombre}
                        {Number(principal.precio) > 0 && ` · ${formatoPrecio.format(Number(principal.precio))}`}
                      </span>
                    </p>
                  )}
                </div>
                {!principal && (
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted">$</span>
                    <input id="precio" type="number" inputMode="decimal" min="0.01" max={MAX_PRECIO} step="0.01"
                      value={formulario.precio} className={`${claseCampo} pl-8`}
                      onChange={(evento) => cambiarCampo('precio', evento.target.value)} disabled={cargando} required />
                  </div>
                )}
                {/* Un combo tiene un solo precio, salvo los viejos que ya traen tamaños. */}
                {(!esCombo || formulario.variaciones.length > 0) && (
                  <CampoVariaciones
                    filas={formulario.variaciones}
                    onCambiar={(variaciones) => setFormulario((actual) => ({ ...actual, variaciones }))}
                    nombreCategoria={categoriaElegida.nombre}
                    deshabilitado={cargando}
                  />
                )}
              </div>
            )}

            {esCombo && categoriaElegida && !creandoCategoria && (
              <CampoCombo
                partes={formulario.combo}
                categorias={categorias}
                productos={productosParaCombo.filter((producto) => producto.idProducto !== idEdicion)}
                onCambiar={(combo) => setFormulario((actual) => ({ ...actual, combo }))}
                onAbrir={abrirParte}
                deshabilitado={cargando}
              />
            )}

            <div className="flex flex-col gap-2">
              <label htmlFor="descripcion" className="text-sm">
                Descripción <span className="text-muted">(opcional)</span>
              </label>
              <input id="descripcion" value={formulario.descripcion} className={claseCampo}
                onChange={(evento) => cambiarCampo('descripcion', evento.target.value)} maxLength={MAX_DESCRIPCION_PRODUCTO} disabled={cargando} />
            </div>

            <CampoFotoProducto
              urlActual={fotoActual}
              archivo={fotoNueva}
              quitar={quitarFoto}
              categoria={categoriaElegida?.nombre ?? ''}
              onElegir={elegirFoto}
              onQuitar={quitarFotoElegida}
              error={errorFoto}
              deshabilitado={cargando}
            />

            {/* Vienen con un valor por defecto: se muestran resumidos y se abren para cambiarlos. */}
            {categoriaElegida && !creandoCategoria && (
              <SeccionResumen
                titulo="Extras"
                resumen={resumenExtras}
                abierta={seccionAbierta === 'extras'}
                onAlternar={() => alternarSeccion('extras')}
              >
                {extrasDeEjemplo && extrasDeCategoria.length > 0 && (
                  <Aviso tipo="info" titulo="Datos de ejemplo">
                    Los extras todavía no están conectados con la base: lo que elijas acá no se guarda.
                  </Aviso>
                )}
                {extrasDeCategoria.length > 0 && (
                  <ListaCasillas
                    etiqueta="Extras que admite"
                    opciones={extrasDeCategoria.map((extra) => ({
                      id: String(extra.idExtra),
                      nombre: extra.nombre,
                      detalle: extra.precioAdicional > 0 ? `+${formatoPrecio.format(extra.precioAdicional)}` : 'Sin cargo',
                    }))}
                    elegidas={formulario.idExtras}
                    onCambiar={(idExtras) => setFormulario((actual) => ({ ...actual, idExtras }))}
                    deshabilitado={cargando}
                  />
                )}
                {/* Con datos de ejemplo no se crea: no se guardaría. */}
                {!extrasDeEjemplo && (
                  <CrearExtraRapido
                    key={categoriaElegida.idCategoria}
                    idCategoria={categoriaElegida.idCategoria}
                    nombreCategoria={categoriaElegida.nombre}
                    onCreado={agregarExtraCreado}
                    deshabilitado={cargando}
                  />
                )}
              </SeccionResumen>
            )}

            {sucursales.length === 0 ? (
              <p className="text-sm text-danger">No hay sucursales activas disponibles.</p>
            ) : (
              <SeccionResumen
                titulo="Disponible en"
                resumen={resumenSucursales}
                invalido={formulario.idSucursales.length === 0}
                abierta={seccionAbierta === 'sucursales'}
                onAlternar={() => alternarSeccion('sucursales')}
              >
                <ListaCasillas
                  etiqueta="Sucursales donde está disponible"
                  opciones={sucursales.map((otra) => ({ id: String(otra.idSucursal), nombre: otra.nombre }))}
                  elegidas={formulario.idSucursales}
                  onCambiar={(idSucursales) => setFormulario((actual) => ({ ...actual, idSucursales }))}
                  deshabilitado={cargando}
                />
              </SeccionResumen>
            )}
          </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
