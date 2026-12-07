// Ícono representativo de cada categoría del menú (Caja, Productos).
import type { LucideProps } from 'lucide-react'
import {
  Croissant, CupSoda, Hamburger, IceCreamCone, Pizza, Popcorn, Salad, Sandwich, UtensilsCrossed, type LucideIcon,
} from '@/components/icons'

const iconoPorCategoria: Record<string, LucideIcon> = {
  Hamburguesas: Hamburger,
  Pizzas: Pizza,
  Empanadas: Croissant,
  Sándwiches: Sandwich,
  Ensaladas: Salad,
  'Papas fritas': Popcorn,
  Platos: Salad,
  Bebidas: CupSoda,
  Postres: IceCreamCone,
}

// Para donde se pide el componente y no el elemento (ej. opciones de un Desplegable).
export function iconoDeCategoria(categoria: string): LucideIcon {
  return iconoPorCategoria[categoria] ?? UtensilsCrossed
}

export function IconoCategoria({ categoria, ...props }: LucideProps & { categoria: string }) {
  const Icono = iconoPorCategoria[categoria] ?? UtensilsCrossed
  return <Icono {...props} />
}
