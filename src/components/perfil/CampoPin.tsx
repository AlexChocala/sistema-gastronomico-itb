'use client'

import { useState } from 'react'
import { LockKeyhole } from '@/components/icons'
import { ConfigurarPin } from './ConfigurarPin'
import { Dato } from './Dato'

export function CampoPin({ tienePin: inicial }: { tienePin: boolean }) {
  const [tienePin, setTienePin] = useState(inicial)
  return (
    <Dato icono={LockKeyhole} label="PIN de caja"
      accion={<ConfigurarPin onActualizado={setTienePin} texto={tienePin ? 'Ver' : 'Crear'} />}>
      {tienePin ? 'Configurado' : 'Sin PIN'}
    </Dato>
  )
}
