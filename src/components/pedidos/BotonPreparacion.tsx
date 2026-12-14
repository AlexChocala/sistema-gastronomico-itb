// El botón que hace avanzar un pedido mientras se prepara. Lo usan Cocina y Pedidos, para
// que el mismo paso se vea igual en las dos: blanco para empezar, naranja para terminar.
// `disabled` mientras responde el servidor: el botón queda en el mismo lugar y un doble
// toque pasaría el pedido de "Nuevo" a "Listo" sin querer.

import { claseRelieve } from '@/components/ui/estilos-formulario'

export function BotonPreparacion({ enPreparacion, disabled, onClick, grande = false }: {
  enPreparacion: boolean
  disabled: boolean
  onClick: () => void
  // Más alto y con letra más grande, para la pantalla de Cocina.
  grande?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`w-full cursor-pointer rounded-full ${grande ? 'py-4 text-xl' : 'py-3'} font-semibold disabled:cursor-wait disabled:opacity-60 ${
        enPreparacion ? 'bg-brand text-on-brand hover:bg-brand-hover' : 'border-2 border-border bg-surface hover:border-text/30'
      } ${claseRelieve}`}
    >
      {enPreparacion ? 'Pedido listo' : 'Empezar a preparar'}
    </button>
  )
}
