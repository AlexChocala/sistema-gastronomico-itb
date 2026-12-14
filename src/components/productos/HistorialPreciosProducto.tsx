'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from '@/components/icons'
import { Aviso } from '@/components/ui/Aviso'
import { Card } from '@/components/ui/Card'
import { claseBotonIcono, claseBotonSecundario } from '@/components/ui/estilos-formulario'
import { solicitarJson } from '@/lib/utils/solicitud-json'
import type { HistorialPrecios } from '@/lib/productos/historial-precios'

const precio = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const fecha = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function HistorialPreciosProducto({ producto, onCerrar }: {
  producto: { idProducto: number; nombre: string }; onCerrar: () => void
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useId()
  const [pagina, setPagina] = useState(1)
  const [idVariacion, setIdVariacion] = useState<number | null>(null)
  const [intento, setIntento] = useState(0)
  const clave = `${producto.idProducto}/${idVariacion ?? 'base'}/${pagina}/${intento}`
  const [resultado, setResultado] = useState<{ clave: string; datos: HistorialPrecios | null; error: string | null } | null>(null)
  const cargando = resultado?.clave !== clave
  const datos = resultado?.datos ?? null
  const error = !cargando ? resultado?.error : null

  useEffect(() => {
    const elemento = dialogo.current
    elemento?.showModal()
    return () => { if (elemento?.open) elemento.close() }
  }, [])

  useEffect(() => {
    let vigente = true
    const control = new AbortController()
    const parametros = new URLSearchParams({ pagina: String(pagina) })
    if (idVariacion !== null) parametros.set('variacion', String(idVariacion))
    solicitarJson<HistorialPrecios>(`/api/productos/gestion/${producto.idProducto}/historial-precios?${parametros}`,
      { signal: control.signal }, { accion: 'cargar el historial de precios', mensajeNoEncontrado: 'El producto no está disponible o no tenés permiso para consultar su historial. Actualizá la lista de productos.' })
      .then(datos => { if (vigente) setResultado({ clave, datos, error: null }) })
      .catch(error => { if (vigente) setResultado({ clave, datos: null, error: error instanceof Error ? error.message : 'No pudimos cargar el historial de precios.' }) })
    return () => { vigente = false; control.abort() }
  }, [producto.idProducto, idVariacion, pagina, clave])

  function elegirHistorial(siguiente: number | null) {
    setIdVariacion(siguiente)
    setPagina(1)
  }

  function cerrar() { dialogo.current?.close(); onCerrar() }

  return <dialog ref={dialogo} aria-labelledby={titulo} onCancel={e => { e.preventDefault(); cerrar() }}
    onClick={e => { if (e.target === e.currentTarget) cerrar() }}
    className="m-auto w-full max-w-lg overflow-visible border-0 bg-transparent p-4 text-text backdrop:bg-overlay/40">
    <Card className="max-w-none! rounded-3xl! border-0! flex max-h-[calc(100dvh-4rem)] min-w-0 flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titulo} className="text-lg font-semibold">Historial de precios</h2>
          <p className="mt-1 break-words text-sm text-muted">{producto.nombre}</p>
        </div>
        <button type="button" aria-label="Cerrar historial de precios" className={`${claseBotonIcono} shrink-0 text-muted hover:bg-bg hover:text-text`} onClick={cerrar}><X className="size-5" aria-hidden="true" /></button>
      </header>
      {cargando && <p role="status" className="text-sm text-muted">Cargando historial…</p>}
      {error && <Aviso tipo="error" accion={{ texto: 'Reintentar', onClick: () => setIntento(n => n + 1) }}>{error}</Aviso>}
      {datos && !error && !cargando && <>
        {/* Sin variaciones no hay nada que elegir: no se muestra ningún botón. */}
        {datos.variaciones.length > 0 && (
          <div className="segmentado shrink-0" role="tablist" aria-label="Precio a consultar">
            <button type="button" role="tab" aria-selected={datos.historial.tipo === 'base'} className="segmentado-item" onClick={() => elegirHistorial(null)}>Precio base</button>
            {datos.variaciones.map(variacion => (
              <button key={variacion.idVariacion} type="button" role="tab" className="segmentado-item"
                aria-selected={datos.historial.idVariacion === variacion.idVariacion}
                onClick={() => elegirHistorial(variacion.idVariacion)}>
                {variacion.nombre}{variacion.disponible ? '' : ' (inactiva)'}
              </button>
            ))}
          </div>
        )}

        {/* Primero el dato que se viene a buscar: cuánto sale hoy. */}
        <div className="rounded-2xl bg-bg px-4 py-3">
          <p className="text-sm text-muted">{datos.historial.tipo === 'base' ? 'Precio actual' : `Precio actual · ${datos.historial.nombre}`}</p>
          <p className="text-2xl font-bold tabular-nums">{precio.format(datos.historial.precioActual)}</p>
        </div>

        {datos.registros.length ? (
          <section className="flex min-h-0 flex-col gap-1">
            <h3 className="text-sm font-medium">Cambios</h3>
            <ul className="min-h-0 divide-y divide-border overflow-y-auto" aria-label={`Cambios de ${datos.historial.nombre.toLowerCase()} de ${producto.nombre}`}>
              {datos.registros.map(r => {
                const diferencia = r.precioAnterior === null ? null : r.precioNuevo - r.precioAnterior
                return (
                  <li key={r.idHistorial} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm">{diferencia === null ? 'Precio inicial' : diferencia >= 0 ? 'Aumento' : 'Rebaja'}</p>
                      <p className="text-xs text-muted tabular-nums">{fecha.format(new Date(r.fechaCambio))}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold tabular-nums">{precio.format(r.precioNuevo)}</p>
                      {r.precioAnterior !== null && <p className="text-xs text-muted tabular-nums">antes {precio.format(r.precioAnterior)}</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : <p className="text-sm text-muted">Todavía no hay cambios registrados para {datos.historial.tipo === 'base' ? 'el precio base' : `la variación ${datos.historial.nombre}`}. Los próximos cambios se guardarán automáticamente.</p>}

        {datos.totalPaginas > 1 && (
          <nav aria-label="Páginas del historial de precios" className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted">Página {datos.pagina} de {datos.totalPaginas}</p>
            <div className="flex gap-2">
              <button type="button" className={claseBotonSecundario} aria-label="Página anterior de precios" disabled={cargando || datos.pagina <= 1} onClick={() => setPagina(datos.pagina - 1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
              <button type="button" className={claseBotonSecundario} aria-label="Página siguiente de precios" disabled={cargando || datos.pagina >= datos.totalPaginas} onClick={() => setPagina(datos.pagina + 1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
            </div>
          </nav>
        )}
      </>}
    </Card>
  </dialog>
}
