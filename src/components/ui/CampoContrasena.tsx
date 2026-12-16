'use client'

// Campo de contraseña de las ventanas del panel: el mismo en todas, con "mostrar"
// para que se pueda revisar lo escrito (sobre todo en el celular).

import { useState } from 'react'
import { Eye, EyeOff } from '@/components/icons'
import { claseCampo } from '@/components/ui/estilos-formulario'
import { MIN_CONTRASENA } from '@/lib/auth/requisitos-contrasena'

export function CampoContrasena({ etiqueta, valor, onCambiar, deshabilitado, nueva = false }: {
  etiqueta: string
  valor: string
  onCambiar: (valor: string) => void
  deshabilitado: boolean
  // Una contraseña que se está eligiendo (ver lib/auth/requisitos-contrasena.ts).
  nueva?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const Icono = visible ? EyeOff : Eye
  return (
    <label className="flex flex-col gap-2 text-sm">{etiqueta}
      <span className="relative flex">
        <input type={visible ? 'text' : 'password'} value={valor} onChange={(e) => onCambiar(e.target.value)}
          autoComplete={nueva ? 'new-password' : 'current-password'} minLength={nueva ? MIN_CONTRASENA : undefined} maxLength={72}
          required disabled={deshabilitado} className={`${claseCampo} pr-12`} />
        <button type="button" onClick={() => setVisible((actual) => !actual)}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-full text-muted hover:text-text">
          <Icono className="size-4" aria-hidden="true" />
        </button>
      </span>
    </label>
  )
}
