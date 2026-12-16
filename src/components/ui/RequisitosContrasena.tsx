// Lista de requisitos de una contraseña nueva: cada uno se tilda a medida que se cumple.
// Las reglas salen de lib/auth/requisitos-contrasena.ts (las mismas que valida el servidor).

import { Check } from '@/components/icons'
import { REQUISITOS_CONTRASENA } from '@/lib/auth/requisitos-contrasena'

export function RequisitosContrasena({ valor }: { valor: string }) {
  return (
    // Dos columnas para que no estire la tarjeta; el margen negativo la pega al campo que describe.
    <ul aria-label="Requisitos de la contraseña" className="-mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 px-4 text-xs">
      {REQUISITOS_CONTRASENA.map((requisito) => {
        const cumple = requisito.cumple(valor)
        return (
          <li key={requisito.id} className={`flex items-center gap-2 transition-colors ${cumple ? 'font-medium text-text' : 'text-muted'}`}>
            {/* Un punto, no un círculo vacío: así no parece una opción para elegir. */}
            <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
              {cumple ? <Check className="size-3.5 text-success" strokeWidth={3} /> : <span className="size-1.5 rounded-full bg-muted/50" />}
            </span>
            {requisito.texto}
            <span className="sr-only">{cumple ? '(cumplido)' : '(pendiente)'}</span>
          </li>
        )
      })}
    </ul>
  )
}
