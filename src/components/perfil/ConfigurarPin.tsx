'use client'

import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '@/components/ui/Modal'
import { claseBotonAcento, claseBotonSecundario, clasePieVentana, claseBotonPie } from '@/components/ui/estilos-formulario'
import { CampoContrasena } from '@/components/ui/CampoContrasena'

type DatosPin = { pin: string | null; tienePin: boolean; requiereRegenerar: boolean; cambiosRestantes: number; minutosRestantes: number }

function VentanaPin({ onCerrar, onActualizado }: { onCerrar: () => void; onActualizado?: (tienePin: boolean) => void }) {
  // Solo vive mientras la ventana está abierta. No se guarda en cookies ni en el navegador.
  const [actual, setActual] = useState('')
  const [datos, setDatos] = useState<DatosPin | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  // El que tenía antes de cambiarlo, para mostrarlo junto al nuevo.
  const [anterior, setAnterior] = useState<string | null>(null)
  async function enviar(accion: 'consultar' | 'generar') {
    if (ocupado) return
    setOcupado(true); setError('')
    const previo = accion === 'generar' ? datos?.pin ?? null : null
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
      setDatos(resultado); setAnterior(previo); setConfirmando(false); onActualizado?.(resultado.tienePin)
    } catch {
      setError('No se pudo conectar con el servidor. Consultá tu PIN antes de volver a cambiarlo.')
    } finally { setOcupado(false) }
  }
  // La acción del PIN va en el centro y abajo queda un solo botón para salir. Sin PIN,
  // lo principal es generarlo: el de salir va sin resaltar para no competir.
  const tienePin = datos?.tienePin ?? false
  return <Modal titulo={datos ? 'Mi PIN de caja' : 'Confirmá que sos vos'} subtitulo={datos ? 'Para cobrar en Caja.' : 'Para ver o cambiar tu PIN de caja.'}
    onCerrar={onCerrar} ocupado={ocupado} error={error}
    onGuardar={datos ? undefined : evento => { evento.preventDefault(); void enviar('consultar') }} textoGuardar="Continuar"
    pie={!datos ? undefined : confirmando ? <div className={clasePieVentana}>
      <button type="button" disabled={ocupado} onClick={() => setConfirmando(false)} className={`${claseBotonSecundario} ${claseBotonPie}`}>Cancelar</button>
      <button type="button" disabled={ocupado} onClick={() => void enviar('generar')} className={`${claseBotonAcento} ${claseBotonPie}`}>{ocupado ? 'Generando…' : 'Sí, cambiar'}</button>
    </div> : <div className={clasePieVentana}>
      <button type="button" onClick={onCerrar} disabled={ocupado}
        className={`${tienePin ? claseBotonAcento : claseBotonSecundario} ${claseBotonPie}`}>{tienePin ? 'Listo' : 'Cancelar'}</button>
    </div>}>
    {!datos ? <CampoContrasena etiqueta="Contraseña actual" valor={actual} onCambiar={setActual} deshabilitado={ocupado} />
    : <div className="flex flex-col items-center gap-4 text-center">
      {anterior && anterior !== datos.pin && (
        <p className="text-sm text-muted">PIN anterior: <span className="tracking-widest tabular-nums line-through">{anterior}</span></p>
      )}
      {datos.pin && <p aria-label={`Tu PIN: ${datos.pin.split('').join(' ')}`} className="flex justify-center gap-2">
        {datos.pin.split('').map((cifra, i) => (
          <span key={i} aria-hidden="true" className="flex h-16 w-14 items-center justify-center rounded-2xl bg-bg text-3xl font-semibold tabular-nums">{cifra}</span>
        ))}
      </p>}
      {!tienePin && <p className="text-sm">Todavía no tenés PIN.</p>}
      {datos.requiereRegenerar && <p className="text-sm">Generá uno nuevo para poder verlo.</p>}
      {confirmando ? <p className="text-sm">Tu PIN actual dejará de funcionar.</p> : (
        <button type="button" disabled={ocupado || datos.cambiosRestantes === 0}
          onClick={() => tienePin ? setConfirmando(true) : void enviar('generar')}
          className={`${tienePin ? claseBotonSecundario : claseBotonAcento} px-8 py-3`}>
          {ocupado ? 'Generando…' : tienePin ? 'Cambiar PIN' : 'Generar PIN'}
        </button>
      )}
      {!confirmando && <p className="text-xs text-muted">{datos.cambiosRestantes > 0 ? `Te quedan ${datos.cambiosRestantes} cambios en esta hora.` : `Podés cambiarlo en ${datos.minutosRestantes} minutos.`}</p>}
    </div>}
  </Modal>
}

export function ConfigurarPin({ onActualizado, compacto = false, texto = 'Configurar mi PIN' }: {
  onActualizado?: (tienePin: boolean) => void
  compacto?: boolean
  texto?: string
}) {
  const [abierto, setAbierto] = useState(false)
  const cerrar = useCallback(() => setAbierto(false), [])
  return <>
    <button type="button" onClick={() => setAbierto(true)} className={compacto ? 'self-start cursor-pointer text-sm text-accent hover:underline' : claseBotonSecundario}>{texto}</button>
    {abierto && createPortal(<VentanaPin onCerrar={cerrar} onActualizado={onActualizado} />, document.body)}
  </>
}
