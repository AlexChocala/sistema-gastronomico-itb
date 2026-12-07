// Estado del combo en el formulario de productos. Quien carga elige PRODUCTOS; los tamaños
// de cada uno se agregan solos, con la diferencia de precio que ya tienen (se puede
// cambiar). En la base se guarda una opción por producto y tamaño (ComboOpcion).
// Funciones puras, sin interfaz.

import type { GrupoDefinido } from './combos-reglas'

export type ProductoParaCombo = {
  idProducto: number
  nombre: string
  categoria: { nombre: string }
  // De la más barata a la más cara.
  variaciones: { idVariacion: number; nombre: string; precioAdicional: number }[]
}

// `recargos`: solo los que se cambiaron a mano, por idVariacion (0 = producto sin tamaños).
export type FilaProducto = { idProducto: number; recargos: Record<number, string> }
export type FilaParte = { id: number; nombre: string; cantidad: string; permiteCombinar?: boolean; productos: FilaProducto[] }

let siguienteId = 1
const nuevoId = () => siguienteId++

// La parte toma el nombre de la categoría del primer producto ("Bebidas", "Papas fritas").
export function parteNueva(producto: ProductoParaCombo, partes: FilaParte[]): FilaParte {
  const usados = new Set(partes.map((parte) => parte.nombre.trim().toLowerCase()))
  let nombre = producto.categoria.nombre
  for (let numero = 2; usados.has(nombre.toLowerCase()); numero++) nombre = `${producto.categoria.nombre} ${numero}`
  return { id: nuevoId(), nombre, cantidad: '1', productos: [{ idProducto: producto.idProducto, recargos: {} }] }
}

// Los tamaños de un producto con lo que suma cada uno. El más barato viene incluido.
export function tamanosDe(producto: ProductoParaCombo) {
  if (producto.variaciones.length === 0) return [{ idVariacion: null, nombre: null, sugerido: 0 }]
  const base = Math.min(...producto.variaciones.map((v) => v.precioAdicional))
  return producto.variaciones.map((v) => ({
    idVariacion: v.idVariacion, nombre: v.nombre, sugerido: Math.round((v.precioAdicional - base) * 100) / 100,
  }))
}

export function partesIniciales(grupos: GrupoDefinido[] = []): FilaParte[] {
  return grupos.map((grupo) => {
    const productos: FilaProducto[] = []
    for (const opcion of grupo.opciones) {
      let fila = productos.find((p) => p.idProducto === opcion.idProducto)
      if (!fila) productos.push(fila = { idProducto: opcion.idProducto, recargos: {} })
      fila.recargos[opcion.idVariacion ?? 0] = String(opcion.recargo)
    }
    return { id: nuevoId(), nombre: grupo.nombre, cantidad: String(grupo.cantidad), ...(grupo.permiteCombinar ? { permiteCombinar: true } : {}), productos }
  })
}

// Lo que se manda a la API. Con un solo producto que tiene tamaños, el más barato viene
// marcado; con varios productos no se marca ninguno: elige el cliente.
export function partesParaGuardar(partes: FilaParte[], disponibles: ProductoParaCombo[]): GrupoDefinido[] {
  return partes.map((parte) => {
    const opciones = parte.productos.flatMap((fila) => {
      const producto = disponibles.find((p) => p.idProducto === fila.idProducto)
      // Un producto que ya no está disponible para combos se descarta.
      if (!producto) return []
      return tamanosDe(producto).map((tamano, indice) => ({
        idProducto: fila.idProducto,
        idVariacion: tamano.idVariacion,
        recargo: Number(fila.recargos[tamano.idVariacion ?? 0] || tamano.sugerido),
        predeterminada: parte.productos.length === 1 && tamano.idVariacion !== null && indice === 0,
      }))
    })
    return { nombre: parte.nombre.trim(), cantidad: Number(parte.cantidad), ...(parte.permiteCombinar ? { permiteCombinar: true } : {}), opciones }
  })
}
