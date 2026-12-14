'use client'

import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '@/components/ui/Modal'
import { claseBotonAcento, claseBotonSecundario, claseCampo } from '@/components/ui/estilos-formulario'

type DatosPin = { pin: string | null; tienePin: boolean; requiereRegenerar: boolean; cambiosRestantes: number; minutosRestantes: number }

function VentanaPin({ onCerrar, onActualizado }: { onCerrar: () => void; onActualizado?: (tienePin: boolean) => void }) {
  // Solo vive mientras la ventana está abierta. No se guarda en cookies ni en el navegador.
  const [actual, setActual] = useState('')
  const [datos, setDatos] = useState<DatosPin | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  async function enviar(accion: 'consultar' | 'generar') {
    if (ocupado) return
    setOcupado(true); setError('')
    try {
      const respuesta = await fetch('/api/perfil/pin', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion, actual }),
      })
      const resultado = await respuesta.json().catch(() => null)
      if (!respuesta.ok || !resultado || typeof resultado.tienePin !== 'boolean') {
        if (respuesta.status === 401) { setDatos(null); setActual('') }
        setError(typeof resultado?.error === 'string' ? resultado.error : 'No se pudo consultar el PIN.')
        return
      }
      setDatos(resultado); setConfirmando(false); onActualizado?.(resultado.tienePin)
    } catch {
      setError('No se pudo conectar con el servidor. Consultá tu PIN antes de volver a cambiarlo.')
    } finally { setOcupado(false) }
  }
  return <Modal titulo="Mi PIN de caja" subtitulo={datos ? 'Usalo para identificar tus operaciones.' : 'Confirmá tu contraseña para ver o cambiar tu PIN.'}
    onCerrar={onCerrar} ocupado={ocupado} error={error}
    onGuardar={datos ? undefined : evento => { evento.preventDefault(); void enviar('consultar') }} textoGuardar="Continuar"
    pie={datos ? <div className="flex flex-col gap-3">
      {confirmando ? <>
        <p className="text-sm">Tu PIN actual dejará de funcionar.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={ocupado} onClick={() => setConfirmando(false)} className={claseBotonSecundario}>Cancelar</button>
          <button type="button" disabled={ocupado} onClick={() => void enviar('generar')} className={claseBotonAcento}>{ocupado ? 'Generando…' : 'Sí, cambiar'}</button>
        </div>
      </> : <>
        <button type="button" disabled={ocupado || datos.cambiosRestantes === 0} onClick={() => datos.tienePin ? setConfirmando(true) : void enviar('generar')} className={claseBotonSecundario}>
          {ocupado ? 'Generando…' : datos.tienePin ? 'Cambiar PIN' : 'Generar PIN'}
        </button>
        <button type="button" onClick={onCerrar} disabled={ocupado} className={claseBotonAcento}>Listo</button>
      </>}
    </div> : undefined}>
    {!datos ? <label className="flex flex-col gap-2 text-sm">Contraseña actual
      <input type="password" autoComplete="current-password" value={actual} onChange={e => setActual(e.target.value)} required disabled={ocupado} className={claseCampo} />
    </label> : <>
      {datos.pin && <p aria-label="Tu PIN" className="rounded-2xl bg-bg p-5 text-center text-3xl font-semibold tracking-[0.4em] tabular-nums">{datos.pin}</p>}
      {!datos.tienePin && <p className="text-sm">Todavía no tenés PIN. Generá uno para operar en Caja.</p>}
      {datos.requiereRegenerar && <p className="text-sm">Para poder volver a consultar tu PIN, generá uno nuevo. El actual sigue funcionando hasta que lo cambies.</p>}
      <p className="text-xs text-muted">{datos.cambiosRestantes > 0 ? `Te quedan ${datos.cambiosRestantes} cambios en esta hora.` : `Podés volver a cambiarlo en ${datos.minutosRestantes} minutos.`}</p>
      <button type="button" disabled={ocupado} onClick={() => void enviar('consultar')} className="self-start cursor-pointer text-sm text-accent">Volver a consultar</button>
    </>}
  </Modal>
}

export function ConfigurarPin({ onActualizado, compacto = false }: { onActualizado?: (tienePin: boolean) => void; compacto?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const cerrar = useCallback(() => setAbierto(false), [])
  return <>
    <button type="button" onClick={() => setAbierto(true)} className={compacto ? 'self-start cursor-pointer text-sm text-accent hover:underline' : claseBotonSecundario}>Configurar mi PIN</button>
    {abierto && createPortal(<VentanaPin onCerrar={cerrar} onActualizado={onActualizado} />, document.body)}
  </>
}
