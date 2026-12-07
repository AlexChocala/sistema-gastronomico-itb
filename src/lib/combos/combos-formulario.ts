// Estado del combo en el formulario de productos. Quien carga elige PRODUCTOS; los tamaños
// de cada uno se agregan solos, con la diferencia de precio que ya tienen (se puede
// cambiar). En la base se guarda una opción por producto y tamaño (ComboOpcion).
// Funciones puras, sin interfaz.

import type { GrupoDefinido } from './combos-reglas'

export type ProductoParaCombo = {
  idProducto: number
  nombre: string
  categoria: { idCategoria?: number; nombre: string }
  // De la más barata a la más cara.
  variaciones: { idVariacion: number; nombre: string; precioAdicional: number }[]
}

// `recargos`: solo los que se cambiaron a mano, por idVariacion (0 = producto sin tamaños).
export type FilaProducto = { idProducto: number; recargos: Record<number, string> }
export type FilaParte = {
  id: number; nombre: string; cantidad: string; permiteCombinar?: boolean; productos: FilaProducto[]
  // Parte surtida: toda la categoría, sin productos elegidos.
  idCategoria?: number
}

let siguienteId = 1
const nuevoId = () => siguienteId++

// Sin repetir el nombre de otra parte: "Bebidas", "Bebidas 2".
function nombreLibre(base: string, partes: FilaParte[]) {
  const usados = new Set(partes.map((parte) => parte.nombre.trim().toLowerCase()))
  let nombre = base
  for (let numero = 2; usados.has(nombre.toLowerCase()); numero++) nombre = `${base} ${numero}`
  return nombre
}

// La parte toma el nombre de la categoría del primer producto ("Bebidas", "Papas fritas").
export function parteNueva(producto: ProductoParaCombo, partes: FilaParte[]): FilaParte {
  return {
    id: nuevoId(), nombre: nombreLibre(producto.categoria.nombre, partes), cantidad: '1',
    productos: [{ idProducto: producto.idProducto, recargos: {} }],
  }
}

// Arranca en 12, el caso común (docena); se cambia a 6 para media.
export function parteSurtida(categoria: { idCategoria: number; nombre: string }, partes: FilaParte[]): FilaParte {
  return { id: nuevoId(), nombre: nombreLibre(categoria.nombre, partes), cantidad: '12', productos: [], idCategoria: categoria.idCategoria }
}

// Los tamaños de un producto con lo que suma cada uno. El más barato viene incluido.
export function tamanosDe(producto: ProductoParaCombo) {
  if (producto.variaciones.length === 0) return [{ idVariacion: null, nombre: null, sugerido: 0 }]
  const base = Math.min(...producto.variaciones.map((v) => v.precioAdicional))
  return producto.variaciones.map((v) => ({
    idVariacion: v.idVariacion, nombre: v.nombre, sugerido: Math.round((v.precioAdicional - base) * 100) / 100,
  }))
}

// En una línea, qué va a ver el cliente con esta parte tal como está cargada.
export function resumenParte(parte: FilaParte, disponibles: ProductoParaCombo[]) {
  const cantidad = Number(parte.cantidad)
  if (!Number.isInteger(cantidad) || cantidad < 1) return 'Falta la cantidad.'
  const repetir = cantidad > 1 ? ' y puede repetir' : ''
  if (parte.idCategoria) {
    const categoria = disponibles.find((p) => p.categoria.idCategoria === parte.idCategoria)?.categoria.nombre
    return `El cliente elige ${cantidad} de ${categoria ?? 'la categoría'}${repetir}.`
  }
  const productos = parte.productos.flatMap((fila) => disponibles.find((p) => p.idProducto === fila.idProducto) ?? [])
  const opciones = productos.reduce((suma, producto) => suma + tamanosDe(producto).length, 0)
  if (opciones <= 1) return cantidad === 1 ? 'Viene incluido.' : `Vienen ${cantidad}, incluidos.`
  if (parte.permiteCombinar) return 'El cliente elige uno o varios, una unidad de cada uno.'
  if (productos.length === 1 && cantidad === 1) return 'El cliente elige el tamaño.'
  return `El cliente elige ${cantidad}${repetir}.`
}

export function partesIniciales(grupos: GrupoDefinido[] = []): FilaParte[] {
  return grupos.map((grupo) => {
    const productos: FilaProducto[] = []
    for (const opcion of grupo.opciones) {
      let fila = productos.find((p) => p.idProducto === opcion.idProducto)
      if (!fila) productos.push(fila = { idProducto: opcion.idProducto, recargos: {} })
      fila.recargos[opcion.idVariacion ?? 0] = String(opcion.recargo)
    }
    return {
      id: nuevoId(), nombre: grupo.nombre, cantidad: String(grupo.cantidad), productos,
      ...(grupo.permiteCombinar ? { permiteCombinar: true } : {}),
      ...(grupo.idCategoria ? { idCategoria: grupo.idCategoria } : {}),
    }
  })
}

// Lo que se manda a la API. Con un solo producto que tiene tamaños, el más barato viene
// marcado; con varios productos no se marca ninguno: elige el cliente.
export function partesParaGuardar(partes: FilaParte[], disponibles: ProductoParaCombo[]): GrupoDefinido[] {
  return partes.map((parte) => {
    if (parte.idCategoria) {
      return { nombre: parte.nombre.trim(), cantidad: Number(parte.cantidad), idCategoria: parte.idCategoria, opciones: [] }
    }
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
