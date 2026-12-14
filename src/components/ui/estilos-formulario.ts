// Clases compartidas por los formularios del panel (productos, categorías y extras),
// para que campos y botones se vean igual en todos.

export const claseCampo =
  'w-full rounded-full border border-border control bg-surface px-4 outline-none transition-colors focus:border-accent disabled:opacity-60'

// Relieve común a los botones principal y secundario: solo cambia el color. Con mouse crece la
// sombra, sin moverse de lugar, y al tocarlo se hunde (en el celular es la respuesta, porque no hay hover).
export const claseRelieve =
  'shadow-sm transition-[background-color,border-color,box-shadow,scale] hover:shadow-md active:scale-97 active:shadow-none disabled:scale-100! disabled:shadow-none! motion-reduce:scale-100!'

export const claseBotonSecundario =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full control border border-border bg-surface px-5 hover:border-text/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border ' + claseRelieve

export const claseBotonAcento =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full control bg-brand px-5 text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted ' + claseRelieve

// El contorno fijo dice que se puede tocar: en el celular no hay hover que lo avise.
export const claseBotonIcono =
  'flex size-11 sm:size-9 cursor-pointer items-center justify-center rounded-full border border-border transition-colors disabled:cursor-not-allowed disabled:opacity-50'

// Campo y botón "Crear" de la creación rápida (un poco más compactos).
export const claseCampoCompacto =
  'rounded-full border border-border bg-surface px-4 py-2 outline-none focus:border-accent disabled:opacity-60'

export const claseBotonCrear =
  'shrink-0 cursor-pointer rounded-full bg-brand px-4 py-2 font-medium text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted'

// Acción de texto dentro de un formulario ("Agregar tamaños", "Nuevo extra", "Editar").
export const claseBotonTexto =
  'inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md text-sm text-accent hover:underline focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50'

// Botones al pie de una ventana. En celular van apilados, con el principal arriba (col-reverse:
// en el código el secundario se escribe primero); en PC, mitad y mitad (si hay uno solo, ocupa todo).
export const clasePieVentana = 'flex flex-col-reverse gap-2 sm:grid sm:grid-cols-2 sm:[&>:only-child]:col-span-2'
export const claseBotonPie = 'px-6 py-3'
