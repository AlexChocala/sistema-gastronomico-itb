'use client'

// PIN de caja de la persona, en Perfil. Con el PIN se identifica quién cobra en Caja y en
// "Entregado y cobrado". Lo genera el sistema: 4 números que se muestran una sola vez.

import { useState } from 'react'
import { LockKeyhole } from '@/components/icons'

export function CampoPin({ tienePin: tienePinInicial }: { tienePin: boolean }) {
  const [tienePin, setTienePin] = useState(tienePinInicial)
  const [pinNuevo, setPinNuevo] = useState('')
  const [generando, setGenerando] = useState(false)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)

  async function generar() {
    setConfirmando(false)
    setError('')
    setGenerando(true)
    try {
      const respuesta = await fetch('/api/perfil/pin', { method: 'POST' })
      const datos = await respuesta.json().catch(() => null)
      if (!respuesta.ok || typeof datos?.pin !== 'string') {
        setError(typeof datos?.error === 'string' ? datos.error : 'No se pudo generar el PIN.')
        return
      }
      setTienePin(true)
      setPinNuevo(datos.pin)
    } catch {
      setError('No se pudo conectar con el servidor.')
    } finally {
      setGenerando(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3 rounded-2xl bg-bg p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-muted">
          <LockKeyhole className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted">PIN de caja</p>
          <p>{tienePin ? 'Configurado' : 'Sin PIN'}</p>
        </div>
      </div>

      {pinNuevo && (
        <div role="status" className="flex flex-col gap-1 rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Tu PIN nuevo</p>
          <p className="text-3xl font-semibold tracking-[0.4em] tabular-nums">{pinNuevo}</p>
          <p className="text-xs text-muted">Anotalo: no se puede volver a ver. Si lo olvidás, generá otro.</p>
        </div>
      )}

      {confirmando ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">Tu PIN actual va a dejar de funcionar. ¿Generar uno nuevo?</p>
          <button type="button" onClick={generar} className="cursor-pointer rounded-full bg-brand px-4 py-2 text-sm text-on-brand hover:bg-brand-hover">Sí, cambiar</button>
          <button type="button" onClick={() => setConfirmando(false)} className="cursor-pointer rounded-full border border-border px-4 py-2 text-sm hover:bg-surface-muted">Cancelar</button>
        </div>
      ) : (
      <div>
        <button
          type="button"
          onClick={() => (tienePin ? setConfirmando(true) : generar())}
          disabled={generando}
          className="inline-flex cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {generando ? 'Generando…' : tienePin ? 'Cambiar PIN' : 'Generar PIN'}
        </button>
      </div>
      )}
      <p className="text-xs text-muted">Podés cambiarlo hasta 5 veces por hora.</p>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  )
}
