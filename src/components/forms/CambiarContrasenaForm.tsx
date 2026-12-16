'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { CampoAcceso } from '@/components/acceso/CampoAcceso'
import { AvisoError, TarjetaAcceso } from '@/components/acceso/ElementosAcceso'
import { Button, estilosBoton } from '@/components/ui/Button'
import { LockKeyhole, ShieldCheck } from '@/components/icons'
import { RequisitosContrasena } from '@/components/ui/RequisitosContrasena'
import { MENSAJE_CONTRASENA, MIN_CONTRASENA, contrasenaValida } from '@/lib/auth/requisitos-contrasena'
import type { DatosCambioContrasena, ResultadoCambioContrasena } from '@/lib/auth/cambiar-contrasena'

interface CambiarContrasenaFormProps {
  accion: (datos: DatosCambioContrasena) => Promise<ResultadoCambioContrasena>
  cambioObligatorio?: boolean
}

export function CambiarContrasenaForm({ accion, cambioObligatorio = false }: CambiarContrasenaFormProps) {
  const [actual, setActual] = useState('')
  const [password, setPassword] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [guardada, setGuardada] = useState(false)

  async function manejarSubmit(evento: FormEvent) {
    evento.preventDefault()
    if (cargando) return
    setError('')
    if (!contrasenaValida(password)) { setError(MENSAJE_CONTRASENA); return }
    if (password !== confirmacion) { setError('Las contraseñas nuevas no coinciden.'); return }
    if (!cambioObligatorio && actual === password) { setError('Elegí una contraseña diferente de la actual.'); return }
    setCargando(true)
    try {
      const resultado = await accion({ actual, nueva: password, confirmacion })
      if (resultado.error) { setError(resultado.error); return }
      setActual(''); setPassword(''); setConfirmacion(''); setGuardada(true)
    } catch {
      setError('No se pudo actualizar la contraseña. Intentá nuevamente.')
    } finally { setCargando(false) }
  }

  if (guardada) return (
    <TarjetaAcceso icono={ShieldCheck} titulo="Contraseña actualizada" descripcion="Tu nueva contraseña ya está guardada.">
      <Link href={cambioObligatorio ? '/dashboard' : '/perfil'} className={`${estilosBoton({ variant: 'acento' })} rounded-full!`}>
        {cambioObligatorio ? 'Continuar' : 'Volver a mi perfil'}
      </Link>
    </TarjetaAcceso>
  )

  return (
    <TarjetaAcceso
      icono={ShieldCheck}
      titulo={cambioObligatorio ? 'Creá tu contraseña' : 'Cambiá tu contraseña'}
      descripcion={cambioObligatorio
        ? <>La contraseña temporal sirve solo para el primer ingreso.<br />Elegí una nueva y segura.</>
        : 'Para proteger tu cuenta, confirmá tu contraseña actual y elegí una nueva.'}
    >
      <form onSubmit={manejarSubmit} className="flex flex-col gap-5">
        {/* En el primer ingreso ya entró con la temporal: no se la pedimos de nuevo. */}
        {!cambioObligatorio && (
          <CampoAcceso id="actual" label="Contraseña actual" type="password" icono={LockKeyhole}
            autoComplete="current-password" value={actual} onChange={e => setActual(e.target.value)} required disabled={cargando} />
        )}
        <CampoAcceso id="password" label="Nueva contraseña" type="password" icono={LockKeyhole}
          autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} minLength={MIN_CONTRASENA} required disabled={cargando} />
        <RequisitosContrasena valor={password} />
        <CampoAcceso id="confirmacion" label="Confirmar nueva contraseña" type="password" icono={LockKeyhole}
          autoComplete="new-password" value={confirmacion} onChange={e => setConfirmacion(e.target.value)} minLength={MIN_CONTRASENA} required disabled={cargando} />
        {error && <AvisoError>{error}</AvisoError>}
        <Button type="submit" variant="acento" disabled={cargando} className="rounded-full!">
          {cargando ? 'Guardando...' : 'Guardar contraseña'}
        </Button>
        {!cambioObligatorio && <Link href="/perfil" className={`${estilosBoton({ variant: 'secundario' })} rounded-full!`}>Cancelar</Link>}
      </form>
    </TarjetaAcceso>
  )
}
