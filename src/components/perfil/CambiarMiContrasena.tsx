'use client'

import { useCallback, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Modal } from '@/components/ui/Modal'
import { claseBotonSecundario } from '@/components/ui/estilos-formulario'
import { CampoContrasena } from '@/components/ui/CampoContrasena'
import { RequisitosContrasena } from '@/components/ui/RequisitosContrasena'
import { LockKeyhole } from '@/components/icons'
import { Dato } from './Dato'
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
    <Modal titulo={guardada ? 'Contraseña actualizada' : verificada ? 'Cambiar mi contraseña' : 'Confirmá que sos vos'}
      subtitulo={guardada ? 'Tu nueva contraseña ya está guardada.' : verificada ? 'Elegí una contraseña nueva.' : 'Para cambiar tu contraseña.'}
      onCerrar={onCerrar} ocupado={ocupado} error={error}
      onGuardar={guardada ? undefined : continuar} textoGuardar={verificada ? 'Guardar contraseña' : 'Continuar'}>
      {guardada ? <p role="status" className="text-sm">Podés seguir trabajando con tu sesión actual.</p> : !verificada ? (
        <CampoContrasena etiqueta="Contraseña actual" valor={actual} onCambiar={setActual} deshabilitado={ocupado} />
      ) : <>
        <CampoContrasena key="nueva" etiqueta="Nueva contraseña" valor={nueva} onCambiar={setNueva} deshabilitado={ocupado} nueva />
        <CampoContrasena etiqueta="Confirmar nueva contraseña" valor={confirmacion} onCambiar={setConfirmacion} deshabilitado={ocupado} nueva />
        <RequisitosContrasena valor={nueva} />
      </>}
    </Modal>
  )
}

export function CambiarMiContrasena({ abrirInicial = false, className = '' }: { abrirInicial?: boolean; className?: string }) {
  const [abierto, setAbierto] = useState(abrirInicial)
  const router = useRouter()
  const cerrar = useCallback(() => {
    setAbierto(false)
    if (abrirInicial) router.replace('/perfil', { scroll: false })
  }, [abrirInicial, router])
  return <>
    <Dato icono={LockKeyhole} label="Contraseña" className={className}
      accion={<button type="button" onClick={() => setAbierto(true)} aria-label="Cambiar mi contraseña" className={claseBotonSecundario}>Cambiar</button>}>
      ••••••••
    </Dato>
    {abierto && <VentanaContrasena onCerrar={cerrar} />}
  </>
}
