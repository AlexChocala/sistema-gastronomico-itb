// "¿Sumás una bebida o un postre?" del carrito. Salen del menú vigente de la sucursal, así
// que solo se ofrece lo que está disponible. De lo que el pedido ya tiene no se sugiere
// más: con una bebida en el carrito, quedan los postres.

import type { CategoriaMenu, ProductoMenu } from '@/lib/sucursales/sucursales-publicas'

export const MAX_SUGERENCIAS = 3

type Tipo = 'bebida' | 'postre'

// Las categorías las nombra cada negocio: se reconocen por el nombre.
export function tipoDeCategoria(nombre: string): Tipo | null {
  if (/bebida/i.test(nombre)) return 'bebida'
  if (/postre|helado/i.test(nombre)) return 'postre'
  return null
}

export type Sugerencia = { producto: ProductoMenu; categoria: string; tipo: Tipo }

export function candidatosDeSugerencia(categorias: CategoriaMenu[]): Sugerencia[] {
  return categorias.flatMap((categoria) => {
    const tipo = tipoDeCategoria(categoria.nombre)
    return tipo ? categoria.productos.map((producto) => ({ producto, categoria: categoria.nombre, tipo })) : []
  })
}

// Se alternan los tipos, para no ofrecer tres bebidas habiendo también postres.
export function elegirSugerencias(candidatos: Sugerencia[], idsEnCarrito: number[]) {
  const enCarrito = new Set(idsEnCarrito)
  const cubiertos = new Set(candidatos.filter((c) => enCarrito.has(c.producto.idProducto)).map((c) => c.tipo))
  const porTipo = (['bebida', 'postre'] as const)
    .filter((tipo) => !cubiertos.has(tipo))
    .map((tipo) => candidatos.filter((c) => c.tipo === tipo))
  const elegidas: Sugerencia[] = []
  for (let i = 0; elegidas.length < MAX_SUGERENCIAS && porTipo.some((lista) => i < lista.length); i++) {
    for (const lista of porTipo) {
      if (lista[i] && elegidas.length < MAX_SUGERENCIAS) elegidas.push(lista[i])
    }
  }
  return elegidas
}

export function tituloSugerencias(sugerencias: Sugerencia[]) {
  const tipos = new Set(sugerencias.map((s) => s.tipo))
  if (tipos.size === 2) return '¿Sumás una bebida o un postre?'
  return tipos.has('bebida') ? '¿Sumás una bebida?' : '¿Sumás un postre?'
}
