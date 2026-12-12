'use client'

import { useCallback, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/Modal'
import { claseBotonSecundario, claseCampo } from '@/components/ui/estilos-formulario'
import { guardarMiContrasena, verificarMiContrasena } from '@/lib/auth/acciones-cuenta'

function VentanaContrasena({ onCerrar }: { onCerrar: () => void }) {
  const [actual, setActual] = useState('')
  const [verificada, setVerificada] = useState(false)
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [guardada, setGuardada] = useState(false)

  async function continuar(evento: FormEvent) {
    evento.preventDefault()
    if (ocupado || guardada) return
    setError('')
    setOcupado(true)
    try {
      const resultado = verificada
        ? await guardarMiContrasena({ actual, nueva, confirmacion })
        : await verificarMiContrasena(actual)
      if (resultado.error) { setError(resultado.error); return }
      if (!verificada) setVerificada(true)
      else { setActual(''); setNueva(''); setConfirmacion(''); setGuardada(true) }
    } catch {
      setError('No se pudo completar la operación. Intentá nuevamente.')
    } finally { setOcupado(false) }
  }

  return (
    <Modal titulo={guardada ? 'Contraseña actualizada' : 'Cambiar mi contraseña'}
      subtitulo={guardada ? 'Tu nueva contraseña ya está guardada.' : verificada ? 'Elegí una contraseña nueva.' : 'Confirmá tu contraseña actual para verificar que sos vos.'}
      onCerrar={onCerrar} ocupado={ocupado} error={error}
      onGuardar={guardada ? undefined : continuar} textoGuardar={verificada ? 'Guardar contraseña' : 'Continuar'}>
      {guardada ? <p role="status" className="text-sm">Podés seguir trabajando con tu sesión actual.</p> : !verificada ? (
        <label className="flex flex-col gap-2 text-sm">Contraseña actual
          <input type="password" autoComplete="current-password" value={actual} onChange={e => setActual(e.target.value)} required disabled={ocupado} className={claseCampo} />
        </label>
      ) : <>
        <label className="flex flex-col gap-2 text-sm">Nueva contraseña
          <input type="password" autoComplete="new-password" value={nueva} onChange={e => setNueva(e.target.value)} minLength={6} required disabled={ocupado} className={claseCampo} />
        </label>
        <label className="flex flex-col gap-2 text-sm">Confirmar nueva contraseña
          <input type="password" autoComplete="new-password" value={confirmacion} onChange={e => setConfirmacion(e.target.value)} minLength={6} required disabled={ocupado} className={claseCampo} />
        </label>
        <p className="text-xs text-muted">Al menos 6 caracteres.</p>
      </>}
    </Modal>
  )
}

export function CambiarMiContrasena({ abrirInicial = false }: { abrirInicial?: boolean }) {
  const [abierto, setAbierto] = useState(abrirInicial)
  const router = useRouter()
  const cerrar = useCallback(() => {
    setAbierto(false)
    if (abrirInicial) router.replace('/perfil', { scroll: false })
  }, [abrirInicial, router])
  return <>
    <button type="button" onClick={() => setAbierto(true)} className={claseBotonSecundario + ' self-start'}>Cambiar mi contraseña</button>
    {abierto && <VentanaContrasena onCerrar={cerrar} />}
  </>
}
