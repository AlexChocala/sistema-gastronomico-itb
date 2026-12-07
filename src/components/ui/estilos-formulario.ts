// Clases compartidas por los formularios del panel (productos, categorías y extras),
// para que campos y botones se vean igual en todos.

export const claseCampo =
  'w-full rounded-full border border-border bg-surface px-4 py-2.5 text-sm outline-none transition-colors focus:border-accent disabled:opacity-60'

export const claseBotonSecundario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 py-2.5 text-sm transition-colors hover:bg-bg disabled:cursor-not-allowed disabled:opacity-50'

export const claseBotonAcento =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

export const claseBotonIcono =
  'flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50'

// Campo y botón "Crear" de la creación rápida (un poco más compactos).
export const claseCampoCompacto =
  'rounded-full border border-border bg-surface px-4 py-2 outline-none focus:border-accent disabled:opacity-60'

export const claseBotonCrear =
  'shrink-0 cursor-pointer rounded-full bg-brand px-4 py-2 font-medium text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

// Acción de texto dentro de un formulario ("Agregar tamaños", "Nuevo extra", "Editar").
export const claseBotonTexto =
  'inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md text-sm text-accent hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50'
