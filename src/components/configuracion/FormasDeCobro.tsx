// Selector de formas de cobro: el efectivo siempre está; la transferencia se activa o no.
// Lo usan el asistente de alta y Configuración, para que se vea igual en los dos.

import { Banknote, Check, Landmark } from '@/components/icons'

export function FormasDeCobro({ transferencia, onCambiar }: { transferencia: boolean; onCambiar: (activa: boolean) => void }) {
  const formas = [
    { etiqueta: 'Efectivo', Icono: Banknote, activa: true, fija: true },
    { etiqueta: 'Transferencia', Icono: Landmark, activa: transferencia, fija: false },
  ]
  return (
    <fieldset className="mb-3 grid grid-cols-2 gap-2 [@media(max-height:760px)]:mb-1">
      <legend className="sr-only">Formas de cobro</legend>
      {formas.map(({ etiqueta, Icono, activa, fija }) => (
        <label
          key={etiqueta}
          title={fija ? 'El efectivo siempre está activo' : undefined}
          className="group flex cursor-pointer items-center gap-2 rounded-full border-2 border-border bg-surface px-2.5 py-2 transition-colors hover:border-accent/50 has-checked:border-accent has-checked:bg-accent-soft has-disabled:cursor-default has-disabled:hover:border-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
        >
          <input
            type="checkbox" className="sr-only" checked={activa} disabled={fija}
            onChange={(e) => onCambiar(e.target.checked)}
          />
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-bg text-muted transition-colors group-has-checked:bg-brand group-has-checked:text-on-brand">
            <Icono className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{etiqueta}</span>
          <span
            aria-hidden="true"
            className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-border text-on-brand transition-colors group-has-checked:border-accent group-has-checked:bg-brand"
          >
            <Check className="size-3 opacity-0 group-has-checked:opacity-100" strokeWidth={3} />
          </span>
        </label>
      ))}
    </fieldset>
  )
}
