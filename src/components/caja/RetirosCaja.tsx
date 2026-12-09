'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { X } from '@/components/icons'
import { CampoPinCaja, claseBotonCaja, claseCampoCaja } from './CamposCaja'
import { useCobroSinPin } from '@/lib/negocio/useCobroSinPin'
import { MAX_MOTIVO_RETIRO, montoRetiroDesdeTexto, validarRetiro } from '@/lib/caja/retiros-reglas'
import type { CajaConTurno } from '@/lib/caja/turnos'
import type { RetiroVisible } from '@/lib/caja/retiros'
import { formatearPrecio } from '@/lib/utils/precio'

type Listado = { retiros: RetiroVisible[]; totalRetirado: number; efectivoDisponible: number }
const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación.'

async function pedir<T>(url: string, cuerpo?: unknown): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(url, { cache: 'no-store', ...(cuerpo === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
    }) })
  } catch {
    throw new Error('Se cortó la conexión. Revisá el historial o reintentá este mismo retiro; no abras otro formulario para repetirlo.')
  }
  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok || datos === null) throw new Error(typeof datos?.error === 'string' ? datos.error : 'No se pudo confirmar el resultado. Revisá el historial antes de registrar otro retiro.')
  return datos as T
}

function VentanaRetiros({ caja, onSalir, onActualizar }: { caja: CajaConTurno; onSalir: () => void; onActualizar: () => void }) {
  const [monto, setMonto] = useState('')
  const [motivo, setMotivo] = useState('')
  const [pin, setPin] = useState('')
  // Conservada al reintentar, para que una respuesta perdida no descuente dos veces.
  const [referencia, setReferencia] = useState(() => crypto.randomUUID())
  const [listado, setListado] = useState<Listado | null>(null)
  const [version, setVersion] = useState(0)
  const [cargando, setCargando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [errorListado, setErrorListado] = useState('')
  const [aviso, setAviso] = useState('')
  const sinPin = useCobroSinPin()
  const idTurno = caja.turno?.idTurno

  useEffect(() => {
    let vigente = true
    pedir<Listado>(`/api/caja/retiros?idCaja=${caja.idCaja}&idTurno=${idTurno}`)
      .then(datos => { if (vigente) { setListado(datos); setErrorListado('') } })
      .catch(e => { if (vigente) setErrorListado(mensaje(e)) })
      .finally(() => { if (vigente) setCargando(false) })
    return () => { vigente = false }
  }, [caja.idCaja, idTurno, version])

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    if (enviando) return
    setError('')
    setAviso('')
    try {
      const datos = validarRetiro({ idCaja: caja.idCaja, idTurno, monto: montoRetiroDesdeTexto(monto), motivo, referencia, pin })
      if (!sinPin && !/^\d{4}$/.test(pin)) throw new Error('El PIN tiene que tener 4 números.')
      setEnviando(true)
      const resultado = await pedir<{ retiro: RetiroVisible; repetido: boolean }>('/api/caja/retiros', datos)
      setAviso(resultado.repetido ? 'Este retiro ya estaba registrado. No se descontó nuevamente.' : 'Retiro registrado y descontado del efectivo de caja.')
      setMonto(''); setMotivo(''); setPin(''); setReferencia(crypto.randomUUID())
      setVersion(v => v + 1)
      onActualizar()
    } catch (e) {
      setError(mensaje(e))
      setVersion(v => v + 1)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-overlay p-4 print:hidden">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-retiros" className="m-auto flex w-full max-w-lg flex-col gap-5 rounded-3xl bg-surface p-6 shadow-xl">
        <header className="flex items-start justify-between gap-3">
          <div><h2 id="titulo-retiros" className="text-lg font-semibold">Retiros de {caja.nombre}</h2><p className="mt-1 text-sm text-muted">Salidas de efectivo del turno actual.</p></div>
          <button type="button" onClick={onSalir} disabled={enviando} aria-label="Cerrar retiros" className="cursor-pointer rounded-full p-2 text-muted hover:bg-bg disabled:opacity-50"><X className="size-4" /></button>
        </header>
        {listado && <dl className="rounded-2xl bg-bg p-3 text-sm">
          <div className="flex justify-between gap-3"><dt>Efectivo disponible</dt><dd className="font-semibold">{formatearPrecio(listado.efectivoDisponible)}</dd></div>
          <div className="mt-1 flex justify-between gap-3 text-muted"><dt>Retirado en este turno</dt><dd>{formatearPrecio(listado.totalRetirado)}</dd></div>
        </dl>}
        <form onSubmit={guardar} className="flex flex-col gap-4">
          <fieldset disabled={enviando} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2"><label htmlFor="retiro-monto" className="text-sm">Monto a retirar ($)</label><input id="retiro-monto" type="text" inputMode="decimal" autoComplete="off" value={monto} onChange={e => setMonto(e.target.value)} placeholder="Ej: 1500,50" required maxLength={20} aria-describedby="retiro-monto-ayuda" className={claseCampoCaja} /><p id="retiro-monto-ayuda" className="text-xs text-muted">Sin separadores de miles. Coma o punto para los centavos.</p></div>
            <div className="flex flex-col gap-2"><label htmlFor="retiro-motivo" className="text-sm">Motivo</label><input id="retiro-motivo" value={motivo} onChange={e => setMotivo(e.target.value)} minLength={3} maxLength={MAX_MOTIVO_RETIRO} required placeholder="Ej: pago a proveedor" className={claseCampoCaja} /></div>
            {!sinPin && <CampoPinCaja id="retiro-pin" etiqueta="PIN del responsable autorizado" valor={pin} onCambiar={setPin} />}
            <button type="submit" className={claseBotonCaja}>{enviando ? 'Registrando…' : 'Registrar retiro'}</button>
          </fieldset>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {aviso && <p role="status" className="text-sm text-success">{aviso}</p>}
        </form>
        <section aria-label="Retiros de la caja actual" className="flex flex-col gap-2 border-t border-border pt-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Retiros de la caja actual</h3><button type="button" onClick={() => setVersion(v => v + 1)} disabled={enviando} className="cursor-pointer text-sm text-accent">Actualizar</button></div>
          {cargando && <p className="text-sm text-muted">Cargando retiros…</p>}
          {errorListado && <p role="alert" className="text-sm text-danger">{errorListado}</p>}
          {listado?.retiros.length === 0 && <p className="text-sm text-muted">Todavía no hay retiros en este turno.</p>}
          <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
            {listado?.retiros.map(retiro => <li key={retiro.idRetiro} className="py-3">
              <p className="flex justify-between gap-3"><span className="break-words">{retiro.motivo}</span><strong className="shrink-0">{formatearPrecio(retiro.monto)}</strong></p>
              <p className="mt-1 text-xs text-muted">{retiro.responsable} · {fecha.format(new Date(retiro.fecha))}</p>
            </li>)}
          </ul>
          {listado && listado.retiros.length >= 50 && <p className="text-xs text-muted">Se muestran los últimos 50 retiros. El total incluye todos los del turno.</p>}
        </section>
      </div>
    </div>
  )
}

export function RetirosCaja({ caja, onActualizar }: { caja: CajaConTurno; onActualizar: () => void }) {
  const [abierto, setAbierto] = useState(false)
  return <>
    <button type="button" onClick={() => setAbierto(true)} className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-4 py-2 text-sm transition-colors hover:bg-surface">Retiros de caja</button>
    {abierto && caja.turno && <VentanaRetiros key={caja.turno.idTurno} caja={caja} onSalir={() => setAbierto(false)} onActualizar={onActualizar} />}
  </>
}
