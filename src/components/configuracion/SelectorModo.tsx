'use client'

// Modo del sistema en Configuración (solo administrador). Si el modo elegido permite menos
// usuarios o sucursales de los que hay activos, no se cambia: se avisa qué ajustar, con un
// botón para ir a esa pantalla o cancelar.

import { useEffect, useImperativeHandle, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Aviso } from '@/components/ui/Aviso'
import { AvisoFlotante } from '@/components/ui/AvisoFlotante'
import { TarjetasModo } from '@/components/configuracion/TarjetasModo'
import type { RefCambios } from '@/components/configuracion/ConfiguracionPestanas'
import { claseBotonAcento, claseBotonSecundario } from '@/components/ui/estilos-formulario'
import { INFO_MODOS, type ModoSistema } from '@/lib/negocio/modos'
import { olvidarCobroSinPin } from '@/lib/negocio/useCobroSinPin'

interface Requisito {
  que: 'usuarios' | 'sucursales' | 'reasignar' | 'soloAdmin'
  activos: number
  maximo: number
}

const destino = {
  usuarios: { href: '/usuarios', texto: 'Ir a Usuarios' },
  sucursales: { href: '/sucursales', texto: 'Ir a Sucursales' },
  reasignar: { href: '/usuarios', texto: 'Ir a Usuarios' },
  soloAdmin: { href: '/usuarios', texto: 'Ir a Usuarios' },
}

function textoRequisito({ que, activos, maximo }: Requisito) {
  const sobran = activos - maximo
  if (que === 'usuarios') {
    if (maximo === 1) {
      return `Trabajás solo, así que queda únicamente tu usuario. Hoy hay ${activos} usuarios activos: desactivá ${sobran}.`
    }
    return `Se permiten hasta ${maximo} usuarios en total, contándote a vos y de cualquier rol (empleado, supervisor o administrador). Hoy hay ${activos} activos: desactivá ${sobran}, los que quieras menos a vos.`
  }
  if (que === 'soloAdmin') {
    return `En Emprendedor solo queda el administrador. Hay ${activos === 1 ? '1 empleado o supervisor activo' : `${activos} empleados o supervisores activos`}: desactivalos.`
  }
  if (que === 'reasignar') {
    return `${activos === 1 ? 'Hay 1 persona activa asignada' : `Hay ${activos} personas activas asignadas`} a una sucursal desactivada: pasalas al local que queda o desactivalas.`
  }
  return `Se trabaja con un solo local y hoy hay ${activos} sucursales activas: desactivá ${sobran}.`
}

export function SelectorModo({ modoActual, onPendiente, ref }: {
  modoActual: ModoSistema
  onPendiente: (pendiente: boolean) => void
  ref: RefCambios
}) {
  const router = useRouter()
  const [actual, setActual] = useState(modoActual)
  const [elegido, setElegido] = useState(modoActual)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [requisitos, setRequisitos] = useState<Requisito[]>([])
  const [aviso, setAviso] = useState('')

  function cancelar() {
    setRequisitos([])
    setElegido(actual)
  }

  // Con requisitos a la vista no hay nada para guardar: primero hay que ir a resolverlos.
  const pendiente = elegido !== actual && requisitos.length === 0
  useEffect(() => onPendiente(pendiente), [pendiente, onPendiente])
  useImperativeHandle(ref, () => ({ guardar, descartar: cancelar }))

  async function guardar(): Promise<boolean> {
    setError('')
    setRequisitos([])
    setGuardando(true)
    try {
      const respuesta = await fetch('/api/negocio/modo', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: elegido }),
      })
      const datos = await respuesta.json().catch(() => null)
      if (respuesta.status === 409 && Array.isArray(datos?.requisitos)) {
        setRequisitos(datos.requisitos)
        return false
      }
      if (!respuesta.ok) {
        setError(typeof datos?.error === 'string' ? datos.error : 'No se pudo cambiar el modo.')
        return false
      }
      setActual(elegido)
      olvidarCobroSinPin()
      const mensaje = typeof datos?.mensaje === 'string' ? datos.mensaje : 'Modo cambiado.'
      // En equipo chico el administrador cobra con PIN: si todavía no tiene, lo genera en Perfil.
      setAviso(elegido === 'chico' ? `${mensaje} Para cobrar, generá tu PIN en Perfil.` : mensaje)
      // El menú y las pantallas dependen del modo: se recargan los datos del panel.
      router.refresh()
      return true
    } catch {
      setError('No se pudo conectar con el servidor.')
      return false
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section aria-labelledby="titulo-modo" className="flex flex-col gap-5 rounded-3xl bg-surface p-6 shadow-sm">
      <h2 id="titulo-modo" className="font-semibold">Cómo trabaja tu equipo</h2>

      <TarjetasModo
        nombre="modo-sistema"
        elegido={elegido}
        actual={actual}
        onElegir={(opcion) => { setElegido(opcion); setRequisitos([]); setError('') }}
      />

      {requisitos.length > 0 && (
        <Aviso tipo="info" titulo={`Para pasar a ${INFO_MODOS[elegido].titulo}`}>
          <ul className="mt-1 flex flex-col gap-1">
            {requisitos.map((requisito) => <li key={requisito.que}>{textoRequisito(requisito)}</li>)}
          </ul>
          <p className="mt-1 text-muted">Los que desactives quedan guardados con su historial y los podés volver a activar.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[...new Map(requisitos.map((requisito) => [destino[requisito.que].href, destino[requisito.que]])).values()].map((enlace) => (
              <Link key={enlace.href} href={enlace.href} className={claseBotonAcento}>
                {enlace.texto}
              </Link>
            ))}
            <button type="button" onClick={cancelar} className={claseBotonSecundario}>Cancelar</button>
          </div>
        </Aviso>
      )}

      {error && <Aviso tipo="error">{error}</Aviso>}

      {requisitos.length === 0 && elegido !== actual && (
        <div className="flex justify-end border-t border-border pt-4">
          <button type="button" onClick={() => void guardar()} disabled={guardando} className={claseBotonAcento}>
            {guardando ? 'Guardando…' : 'Cambiar modo'}
          </button>
        </div>
      )}
      {aviso && <AvisoFlotante mensaje={aviso} onCerrar={() => setAviso('')} />}
    </section>
  )
}
