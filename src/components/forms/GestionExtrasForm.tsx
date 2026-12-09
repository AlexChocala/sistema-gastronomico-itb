'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Package, Pencil, Plus, Power } from '@/components/icons'
import { Aviso } from '@/components/ui/Aviso'
import { AvisoFlotante } from '@/components/ui/AvisoFlotante'
import { claseBotonAcento, claseBotonIcono, claseBotonSecundario, claseCampo } from '@/components/ui/estilos-formulario'
import { Buscador, coincideBusqueda } from '@/components/ui/Buscador'
import { EncabezadoGestion } from '@/components/ui/EncabezadoGestion'
import { FiltroEstado, type Estado } from '@/components/ui/FiltroEstado'
import { FiltroSucursal } from '@/components/sucursal/FiltroSucursal'
import { ListaCasillas } from '@/components/ui/ListaCasillas'
import { Modal } from '@/components/ui/Modal'
import { SeccionResumen } from '@/components/ui/SeccionResumen'
import { crearExtra, desactivarExtra, editarExtra, listarExtras } from '@/lib/productos/extras-api'
import type { Extra, RespuestaListadoExtras } from '@/lib/productos/extras-tipos'
import { useExtrasAgotados } from '@/lib/productos/useExtrasAgotados'
import { ExtraEnSucursal } from '@/components/productos/ExtraEnSucursal'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'

function claseChip(activo: boolean) {
  return `inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors ${activo ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'}`
}

const formatoPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function textoPrecio(precio: number) {
  return precio > 0 ? `+${formatoPrecio.format(precio)}` : 'Sin cargo'
}

const sinDatos: RespuestaListadoExtras = { categorias: [], productos: [], extras: [] }
const formularioVacio = { nombre: '', precioAdicional: '', idProductos: [] as number[] }

function mensajeDeError(error: unknown, alternativo: string) {
  return error instanceof Error ? error.message : alternativo
}

// Conserva la categoría elegida si sigue activa; si no, la pedida por URL o la primera.
function categoriaValida(datos: RespuestaListadoExtras, ...candidatas: (number | null)[]) {
  const ids = datos.categorias.map((categoria) => categoria.idCategoria)
  return candidatas.find((id) => id !== null && ids.includes(id)) ?? ids[0] ?? null
}

export function GestionExtrasForm({ idCategoriaInicial, soloDisponibilidad = false }: {
  idCategoriaInicial: number | null
  // Supervisor: ve los extras activos y los marca agotados, sin tocar el catálogo.
  soloDisponibilidad?: boolean
}) {
  const [datos, setDatos] = useState(sinDatos)
  const [esEjemplo, setEsEjemplo] = useState(false)
  const [idCategoria, setIdCategoria] = useState<number | null>(idCategoriaInicial)
  const [formulario, setFormulario] = useState(formularioVacio)
  const [idEdicion, setIdEdicion] = useState<number | null>(null)
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const cerrarMensaje = useCallback(() => setMensaje(''), [])
  // Qué hay en la sucursal activa (la del supervisor, o la que eligió el administrador).
  const { sucursal, puedeElegir } = useSucursalActiva()
  const disponibilidad = useExtrasAgotados(sucursal?.idSucursal ?? null, setError)

  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<Estado>('activos')
  const [verTodasLasSucursales, setVerTodasLasSucursales] = useState(false)
  const verTodas = !soloDisponibilidad && puedeElegir && verTodasLasSucursales

  const categoria = datos.categorias.find((actual) => actual.idCategoria === idCategoria)
  // En una sucursal: los extras de lo que ahí se vende. Uno sin productos asignados no es de
  // ninguna y se muestra siempre, para que no se pierda de vista.
  const extrasVisibles = datos.extras.filter((extra) =>
    extra.activo === (soloDisponibilidad || filtroEstado === 'activos')
    && coincideBusqueda(extra.nombre, busqueda)
    && (verTodas || !disponibilidad.cargado || extra.productos.length === 0
      || extra.productos.some((producto) => disponibilidad.idProductos.includes(producto.idProducto))))
  const extrasDeCategoria = extrasVisibles.filter((extra) => extra.idCategoria === idCategoria)
  const hayExtrasCargados = datos.extras.some((extra) => extra.idCategoria === idCategoria)
  const productosDeCategoria = datos.productos.filter((producto) => producto.idCategoria === idCategoria)
  const [verProductos, setVerProductos] = useState(false)
  const productosMarcados = productosDeCategoria.filter((producto) => formulario.idProductos.includes(producto.idProducto)).length
  const resumenProductos = productosMarcados === 0
    ? 'Ninguno'
    : productosMarcados === productosDeCategoria.length
      ? `Todos (${productosMarcados})`
      : `${productosMarcados} de ${productosDeCategoria.length}`

  async function listar() {
    setCargando(true)
    setError('')
    try {
      const resultado = await listarExtras()
      setDatos(resultado.datos)
      setEsEjemplo(resultado.esEjemplo)
      setIdCategoria((actual) => categoriaValida(resultado.datos, actual, idCategoriaInicial))
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido, 'No se pudieron cargar los extras.'))
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    let paginaActiva = true
    async function cargarInicial() {
      try {
        const resultado = await listarExtras()
        if (paginaActiva) {
          setDatos(resultado.datos)
          setEsEjemplo(resultado.esEjemplo)
          setIdCategoria(categoriaValida(resultado.datos, idCategoriaInicial))
        }
      } catch (errorDesconocido) {
        if (paginaActiva) setError(mensajeDeError(errorDesconocido, 'No se pudieron cargar los extras.'))
      } finally {
        if (paginaActiva) setCargando(false)
      }
    }
    void cargarInicial()
    return () => { paginaActiva = false }
  }, [idCategoriaInicial])

  function elegirCategoria(id: number) {
    setIdCategoria(id)
    // En la URL, para que al recargar se quede en la misma categoría. history nativo y no
    // router.replace: así no se vuelve a renderizar la página en el servidor.
    window.history.replaceState(null, '', `?categoria=${id}`)
  }

  function limpiarFormulario() {
    setFormulario(formularioVacio)
    setIdEdicion(null)
    setError('')
    setMostrarFormulario(false)
  }

  function abrirNuevo() {
    // Lo normal es que un extra nuevo sirva para toda la categoría: se desmarcan las excepciones.
    setFormulario({ ...formularioVacio, idProductos: productosDeCategoria.map((producto) => producto.idProducto) })
    setVerProductos(false)
    setIdEdicion(null)
    setMensaje('')
    setError('')
    setMostrarFormulario(true)
  }

  function editar(extra: Extra) {
    setVerProductos(false)
    setIdEdicion(extra.idExtra)
    setFormulario({
      nombre: extra.nombre,
      precioAdicional: String(extra.precioAdicional),
      idProductos: extra.productos.map((producto) => producto.idProducto),
    })
    setMensaje('')
    setError('')
    setMostrarFormulario(true)
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (idCategoria === null) return
    setCargando(true)
    setMensaje('')
    setError('')
    try {
      const cambios = {
        nombre: formulario.nombre,
        precioAdicional: Number(formulario.precioAdicional),
        idProductos: formulario.idProductos,
      }
      if (idEdicion === null) await crearExtra({ idCategoria, ...cambios })
      else await editarExtra(idEdicion, cambios)
      setMensaje(idEdicion === null ? 'Extra creado.' : 'Extra actualizado.')
      limpiarFormulario()
      await listar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido, 'No se pudo guardar el extra.'))
    } finally {
      setCargando(false)
    }
  }

  async function cambiarEstado(extra: Extra) {
    setCargando(true)
    setMensaje('')
    setError('')
    try {
      if (extra.activo) await desactivarExtra(extra.idExtra)
      else await editarExtra(extra.idExtra, { activo: true })
      setMensaje(extra.activo ? 'Extra desactivado.' : 'Extra activado.')
      await listar()
    } catch (errorDesconocido) {
      setError(mensajeDeError(errorDesconocido, 'No se pudo cambiar el estado del extra.'))
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoGestion
        titulo="Extras"
        descripcion={soloDisponibilidad ? 'Marcá lo que se agotó en tu sucursal.' : 'Lo que el cliente puede sumar.'}
        acciones={!soloDisponibilidad && (
          <button type="button" className={claseBotonAcento} onClick={abrirNuevo} disabled={cargando || !categoria}>
            <Plus className="size-4" />
            Nuevo extra
          </button>
        )}
        buscador={<Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar extra" etiqueta="Buscar extra por nombre" />}
        filtros={!soloDisponibilidad && <>
          {puedeElegir && sucursal && (
            <FiltroSucursal nombre={sucursal.nombre} todas={verTodasLasSucursales} onCambiar={setVerTodasLasSucursales} />
          )}
          <FiltroEstado valor={filtroEstado} onElegir={setFiltroEstado} />
        </>}
      >
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Categorías">
          {datos.categorias.map((actual) => (
            <button
              key={actual.idCategoria}
              type="button"
              role="tab"
              aria-selected={actual.idCategoria === idCategoria}
              onClick={() => elegirCategoria(actual.idCategoria)}
              className={claseChip(actual.idCategoria === idCategoria)}
            >
              {actual.nombre}
              <span className="rounded-full bg-bg px-2 text-xs text-muted tabular-nums">
                {extrasVisibles.filter((extra) => extra.idCategoria === actual.idCategoria).length}
              </span>
            </button>
          ))}
        </div>
      </EncabezadoGestion>

      {esEjemplo && (
        <Aviso tipo="info" titulo="Datos de ejemplo">
          Los extras todavía no están conectados con la base: los cambios son de prueba y se pierden al recargar.
        </Aviso>
      )}
      {error && !mostrarFormulario && (
        <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
      )}

      <section className="flex flex-col gap-4" aria-busy={cargando}>
        {cargando && datos.categorias.length === 0 && (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">Cargando extras...</p>
        )}
        {!cargando && datos.categorias.length === 0 && !error && (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">
            {soloDisponibilidad ? 'No hay productos con categorías activas asignados a tu sucursal.' : 'No hay categorías activas. Creá una en Categorías para cargarle extras.'}
          </p>
        )}
        {categoria && hayExtrasCargados && extrasDeCategoria.length === 0 && (
          <p className="rounded-3xl bg-surface p-10 text-center text-muted">No hay extras con esos filtros.</p>
        )}
        {categoria && !hayExtrasCargados && (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-surface p-10 text-center">
            <p>{categoria.nombre} no tiene extras.</p>
            {!soloDisponibilidad && (<>
              <p className="max-w-md text-sm text-muted">
                Si sus productos no llevan agregados (como las bebidas), no hace falta cargar nada.
              </p>
              <button type="button" className={claseBotonSecundario} onClick={abrirNuevo} disabled={cargando}>
                <Plus className="size-4" />
                Agregar un extra a {categoria.nombre}
              </button>
            </>)}
          </div>
        )}

        <div className="grid-cards [--card-min:15rem]">
          {extrasDeCategoria.map((extra) => (
            <article key={extra.idExtra} className={`panel-card flex flex-col gap-4 transition-shadow hover:shadow-md ${extra.activo ? '' : 'opacity-60'}`}>
              <div className="min-w-0">
                <h3 className="leading-tight">{extra.nombre}</h3>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{textoPrecio(extra.precioAdicional)}</p>
              </div>

              {extra.activo && !verTodas && sucursal && disponibilidad.cargado && (
                <ExtraEnSucursal
                  idExtra={extra.idExtra}
                  nombre={extra.nombre}
                  sucursal={sucursal.nombre}
                  productos={productosDeCategoria.filter((producto) => (
                    disponibilidad.idProductos.includes(producto.idProducto)
                    && extra.productos.some((p) => p.idProducto === producto.idProducto)
                  ))}
                  agotados={disponibilidad.agotados}
                  onMarcar={disponibilidad.marcar}
                />
              )}

              <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-4">
                <p className="inline-flex items-center gap-2 text-sm text-muted">
                  <Package className="size-4" />
                  <span>
                    {extra.productos.length === 0 ? (
                      'En ningún producto'
                    ) : extra.productos.length >= productosDeCategoria.length ? (
                      'En todos los productos'
                    ) : (
                      <>En <span className="font-bold text-text">{extra.productos.length}</span> de {productosDeCategoria.length} productos</>
                    )}
                  </span>
                </p>
                {!soloDisponibilidad && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => editar(extra)}
                      disabled={cargando}
                      aria-label={`Editar ${extra.nombre}`}
                      title="Editar"
                      className={`${claseBotonIcono} text-muted hover:bg-bg hover:text-text`}
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void cambiarEstado(extra)}
                      disabled={cargando}
                      aria-label={`${extra.activo ? 'Desactivar' : 'Activar'} ${extra.nombre}`}
                      title={extra.activo ? 'Desactivar' : 'Activar'}
                      className={`${claseBotonIcono} ${extra.activo ? 'text-muted hover:bg-danger/10 hover:text-danger' : 'text-success hover:bg-success/10'}`}
                    >
                      <Power className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {mostrarFormulario && categoria && (
        <Modal
          titulo={idEdicion === null ? 'Nuevo extra' : 'Editar extra'}
          subtitulo={`Para ${categoria.nombre}`}
          onCerrar={limpiarFormulario}
          onGuardar={guardar}
          textoGuardar={idEdicion === null ? 'Crear extra' : 'Guardar cambios'}
          ocupado={cargando}
          error={error}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor="nombre-extra" className="text-sm">Nombre</label>
            <input id="nombre-extra" value={formulario.nombre} maxLength={80} className={claseCampo}
              placeholder="Ej: Cheddar"
              onChange={(evento) => setFormulario((actual) => ({ ...actual, nombre: evento.target.value }))}
              disabled={cargando} required />
          </div>
          {/* Vacío = sin cargo, igual que en la creación rápida desde el producto. */}
          <div className="flex flex-col gap-2">
            <label htmlFor="precio-extra" className="text-sm">
              Precio adicional <span className="text-muted">(vacío = sin cargo)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted">+$</span>
              <input id="precio-extra" type="number" inputMode="decimal" min="0" step="0.01"
                value={formulario.precioAdicional} placeholder="0" className={`${claseCampo} pl-10`}
                onChange={(evento) => setFormulario((actual) => ({ ...actual, precioAdicional: evento.target.value }))}
                disabled={cargando} />
            </div>
          </div>

          {productosDeCategoria.length === 0 ? (
            <p className="border-t border-border pt-4 text-sm text-muted">
              {categoria.nombre} todavía no tiene productos activos. Podés asignarlo después desde cada producto.
            </p>
          ) : (
            <SeccionResumen
              titulo="Productos que lo admiten"
              resumen={resumenProductos}
              abierta={verProductos}
              onAlternar={() => setVerProductos((actual) => !actual)}
            >
              <ListaCasillas
                etiqueta="Productos que lo admiten"
                opciones={productosDeCategoria.map((producto) => ({ id: String(producto.idProducto), nombre: producto.nombre }))}
                elegidas={formulario.idProductos.map(String)}
                onCambiar={(ids) => setFormulario((actual) => ({ ...actual, idProductos: ids.map(Number) }))}
                deshabilitado={cargando}
              />
            </SeccionResumen>
          )}
        </Modal>
      )}

      {mensaje && <AvisoFlotante mensaje={mensaje} onCerrar={cerrarMensaje} />}
    </div>
  )
}
