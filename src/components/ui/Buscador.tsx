// Buscador de las pantallas de gestión. Con `onBuscar` se busca al apretar Enter (listas que
// se piden al servidor); sin él, quien lo usa filtra a medida que se escribe.

import { Search } from '@/components/icons'

const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function coincideBusqueda(texto: string, busqueda: string) {
  return sinTildes(texto).includes(sinTildes(busqueda.trim()))
}

export function Buscador({ valor, onCambiar, onBuscar, placeholder, etiqueta }: {
  valor: string
  onCambiar: (valor: string) => void
  onBuscar?: () => void
  placeholder: string
  etiqueta: string
}) {
  return (
    <form role="search"
      onSubmit={(evento) => {
        evento.preventDefault()
        onBuscar?.()
      }}
      className="flex w-full items-center gap-2 rounded-full control bg-surface px-4 shadow-sm focus-within:outline-2 focus-within:outline-accent sm:w-80">
      <Search className="size-5 shrink-0 text-muted sm:size-4" />
      <input type="search" maxLength={100} value={valor} onChange={(evento) => onCambiar(evento.target.value)}
        placeholder={placeholder} aria-label={etiqueta}
        className="w-full bg-transparent outline-none placeholder:text-muted" />
    </form>
  )
}
