// Pestañas del panel. El contenido lo dibuja quien las usa, en un elemento con el id
// `idPanel`.
//   'chips': dentro de una tarjeta (Reportes).
//   'segmentado': debajo del título, como Activos | Archivados (Configuración).

const estilos = {
  chips: {
    lista: 'flex gap-1.5 sm:gap-2',
    boton: 'min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-selected:border-accent aria-selected:bg-accent aria-selected:text-on-brand not-aria-selected:border-border not-aria-selected:text-muted not-aria-selected:hover:text-text sm:min-h-9 sm:px-4',
  },
  segmentado: {
    lista: 'segmentado',
    boton: 'segmentado-item',
  },
}

export function Pestanas<T extends string>({ etiqueta, idPanel, opciones, valor, onElegir, estilo = 'chips' }: {
  etiqueta: string
  idPanel: string
  opciones: readonly { id: T; titulo: string }[]
  valor: T
  onElegir: (id: T) => void
  estilo?: keyof typeof estilos
}) {
  const clase = estilos[estilo]
  return (
    <div role="tablist" aria-label={etiqueta} className={`min-w-0 overflow-x-auto overflow-y-hidden ${clase.lista}`}>
      {opciones.map((opcion) => {
        const seleccionada = opcion.id === valor
        return (
          <button
            key={opcion.id}
            id={`pestana-${opcion.id}`}
            type="button"
            role="tab"
            aria-selected={seleccionada}
            aria-controls={idPanel}
            onClick={() => onElegir(opcion.id)}
            className={clase.boton}
          >
            {opcion.titulo}
          </button>
        )
      })}
    </div>
  )
}
