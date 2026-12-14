'use client'

import { useState } from 'react'
import { LockKeyhole } from '@/components/icons'
import { ConfigurarPin } from './ConfigurarPin'

export function CampoPin({ tienePin: inicial }: { tienePin: boolean }) {
  const [tienePin, setTienePin] = useState(inicial)
  return <div className="flex flex-col gap-3">
    <div className="flex items-center gap-3 rounded-2xl bg-bg p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-muted"><LockKeyhole className="size-4" /></span>
      <div><p className="text-xs text-muted">PIN de caja</p><p>{tienePin ? 'Configurado' : 'Sin PIN'}</p></div>
    </div>
    <div><ConfigurarPin onActualizado={setTienePin} /></div>
  </div>
}
