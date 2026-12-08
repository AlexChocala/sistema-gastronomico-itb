'use client'

// Modo del sistema en Configuración (solo administrador). Si el modo elegido permite menos
// usuarios o sucursales de los que hay activos, no se cambia: se avisa qué ajustar, con un
// botón para ir a esa pantalla o cancelar.

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Aviso } from '@/components/ui/Aviso'
import { AvisoFlotante } from '@/components/ui/AvisoFlotante'
import { Radio } from '@/components/ui/Radio'
import { INFO_MODOS, MODOS, type ModoSistema } from '@/lib/negocio/modos'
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

const claseBoton =
  'inline-flex cursor-pointer items-center justify-center rounded-full bg-brand px-5 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50'
const claseBotonSecundario =
  'inline-flex cursor-pointer items-center justify-center rounded-full border border-border px-5 py-2.5 text-sm transition-colors hover:bg-bg'

export function SelectorModo({ modoActual }: { modoActual: ModoSistema }) {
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

  async function guardar() {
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
        return
      }
      if (!respuesta.ok) {
        setError(typeof datos?.error === 'string' ? datos.error : 'No se pudo cambiar el modo.')
        return
      }
      setActual(elegido)
      olvidarCobroSinPin()
      const mensaje = typeof datos?.mensaje === 'string' ? datos.mensaje : 'Modo cambiado.'
      // En equipo chico el administrador cobra con PIN: si todavía no tiene, lo genera en Perfil.
      setAviso(elegido === 'chico' ? `${mensaje} Para cobrar, generá tu PIN en Perfil.` : mensaje)
      // El menú y las pantallas dependen del modo: se recargan los datos del panel.
      router.refresh()
    } catch {
      setError('No se pudo conectar con el servidor.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <section aria-labelledby="titulo-modo" className="flex flex-col gap-5 rounded-3xl bg-surface p-6 shadow-sm">
      <div>
        <h2 id="titulo-modo" className="font-semibold">¿Cómo trabaja tu equipo?</h2>
        <p className="mt-1 text-sm text-muted">El sistema se adapta según el tamaño de tu equipo.</p>
      </div>

      <fieldset className="grid gap-3 md:grid-cols-3">
        <legend className="sr-only">Modo del sistema</legend>
        {MODOS.map((opcion) => (
          <label
            key={opcion}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
              elegido === opcion ? 'border-accent bg-bg' : 'border-border hover:bg-bg'
            }`}
          >
            <Radio name="modo-sistema" value={opcion} checked={elegido === opcion} onChange={() => { setElegido(opcion); setRequisitos([]); setError('') }} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">
                {INFO_MODOS[opcion].titulo}
                {actual === opcion && <span className="ml-2 text-xs font-normal text-muted">(actual)</span>}
              </span>
              <span className="text-sm text-muted">{INFO_MODOS[opcion].descripcion}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {requisitos.length > 0 && (
        <Aviso tipo="info" titulo={`Para pasar a ${INFO_MODOS[elegido].titulo}`}>
          <ul className="mt-1 flex flex-col gap-1">
            {requisitos.map((requisito) => <li key={requisito.que}>{textoRequisito(requisito)}</li>)}
          </ul>
          <p className="mt-1 text-muted">Los que desactives quedan guardados con su historial y los podés volver a activar.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[...new Map(requisitos.map((requisito) => [destino[requisito.que].href, destino[requisito.que]])).values()].map((enlace) => (
              <Link key={enlace.href} href={enlace.href} className={claseBoton}>
                {enlace.texto}
              </Link>
            ))}
            <button type="button" onClick={cancelar} className={claseBotonSecundario}>Cancelar</button>
          </div>
        </Aviso>
      )}

      {error && <Aviso tipo="error">{error}</Aviso>}

      {requisitos.length === 0 && (
        <div>
          <button type="button" onClick={guardar} disabled={guardando || elegido === actual} className={claseBoton}>
            {guardando ? 'Guardando…' : 'Cambiar modo'}
          </button>
        </div>
      )}
      {aviso && <AvisoFlotante mensaje={aviso} onCerrar={() => setAviso('')} />}
    </section>
  )
}
