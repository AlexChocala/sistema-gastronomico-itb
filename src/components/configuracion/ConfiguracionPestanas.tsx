'use client'

// Configuración del administrador, en tres pestañas. Las tres quedan montadas (ocultas)
// para no perder lo cargado. Antes de cambiar de pestaña o salir con cambios sin guardar,
// se pregunta.

import { useRef, useState, type Ref } from 'react'
import { useRouter } from 'next/navigation'
import { SelectorModo } from '@/components/configuracion/SelectorModo'
import { ConfiguracionNegocioForm, type ConfiguracionNegocioFormProps } from '@/components/forms/ConfiguracionNegocioForm'
import { ModalCambiosSinGuardar } from '@/components/ui/ModalCambiosSinGuardar'
import { Pestanas } from '@/components/ui/Pestanas'
import type { ModoSistema } from '@/lib/negocio/modos'
import { useSalidaConCambios } from '@/lib/utils/useSalidaConCambios'

// Lo que cada sección expone para resolver sus cambios pendientes.
export interface CambiosPendientes {
  // false: no se pudo guardar; la sección muestra el motivo.
  guardar: () => Promise<boolean>
  descartar: () => void
}

export type RefCambios = Ref<CambiosPendientes>

const PESTANAS = [
  { id: 'modo', titulo: 'Modo de trabajo' },
  { id: 'restaurante', titulo: 'Tu restaurante' },
  { id: 'cobro', titulo: 'Cobro' },
] as const

type Pestana = (typeof PESTANAS)[number]['id']
type Destino = { pestana: Pestana } | { ruta: string }

export function ConfiguracionPestanas({ modoActual, ...negocio }: { modoActual: ModoSistema } & Pick<ConfiguracionNegocioFormProps, 'inicial' | 'logoUrl' | 'tieneLogo'>) {
  const router = useRouter()
  const [pestana, setPestana] = useState<Pestana>('modo')
  const [modoPendiente, setModoPendiente] = useState(false)
  const [negocioPendiente, setNegocioPendiente] = useState(false)
  // A dónde quería ir mientras se le pregunta qué hacer (null = no se está preguntando).
  const [destino, setDestino] = useState<Destino | null>(null)
  const [guardando, setGuardando] = useState(false)
  const modo = useRef<CambiosPendientes>(null)
  const formulario = useRef<CambiosPendientes>(null)
  const pendiente = modoPendiente || negocioPendiente
  const seccion = () => (modoPendiente ? modo.current : formulario.current)

  const [preguntarSalida] = useState(() => (ruta: string) => setDestino({ ruta }))
  useSalidaConCambios(pendiente, preguntarSalida)

  function irA(a: Destino) {
    if ('pestana' in a) setPestana(a.pestana)
    else router.push(a.ruta)
  }

  function elegirPestana(id: Pestana) {
    if (id === pestana) return
    if (pendiente) setDestino({ pestana: id })
    else setPestana(id)
  }

  async function guardarYSeguir() {
    if (!destino) return
    setGuardando(true)
    const guardado = await seccion()?.guardar()
    setGuardando(false)
    setDestino(null)
    if (guardado) irA(destino)
  }

  function descartarYSeguir() {
    if (!destino) return
    seccion()?.descartar()
    setDestino(null)
    irA(destino)
  }

  return (
    <div className="flex flex-col gap-4">
      <Pestanas estilo="segmentado" etiqueta="Configuración" idPanel="panel-configuracion" opciones={PESTANAS} valor={pestana} onElegir={elegirPestana} />

      <div id="panel-configuracion" role="tabpanel" aria-labelledby={`pestana-${pestana}`}>
        <div hidden={pestana !== 'modo'}>
          <SelectorModo ref={modo} modoActual={modoActual} onPendiente={setModoPendiente} />
        </div>
        <div hidden={pestana === 'modo'}>
          <ConfiguracionNegocioForm
            ref={formulario}
            {...negocio}
            seccion={pestana === 'cobro' ? 'cobro' : 'restaurante'}
            onPendiente={setNegocioPendiente}
          />
        </div>
      </div>

      {destino && (
        <ModalCambiosSinGuardar
          ocupado={guardando}
          onGuardar={() => void guardarYSeguir()}
          onDescartar={descartarYSeguir}
          onSeguir={() => setDestino(null)}
        />
      )}
    </div>
  )
}
