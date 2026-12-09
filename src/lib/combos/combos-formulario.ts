// Estado del combo en el formulario de productos. Cada parte ("Hamburguesa", "Bebida") o
// viene fija (cuántas lleva de cada producto) o la elige el cliente (cuántas, y entre
// cuáles). En la base cada cantidad es un grupo (ComboGrupo) y los productos y tamaños que
// se pueden elegir son sus opciones (ComboOpcion). Funciones puras, sin interfaz.

import { MAX_GRUPOS_COMBO, MAX_OPCIONES_GRUPO, precioIncluido, type GrupoDefinido } from './combos-reglas'

export type ProductoParaCombo = {
  idProducto: number
  nombre: string
  precio: number
  categoria: { idCategoria?: number; nombre: string }
  // De la más barata a la más cara.
  variaciones: { idVariacion: number; nombre: string; precioAdicional: number }[]
}

// `recargos`: solo los que se cambiaron a mano, por idVariacion (0 = producto sin tamaños).
export type FilaProducto = { idProducto: number; cantidad: number; recargos: Record<number, string> }

export type FilaCliente = {
  cantidad: number
  // null = toda la categoría, incluidos los productos que se carguen después.
  permitidos: number[] | null
  // Los que ya estaban guardados, por "idProducto:idVariacion".
  recargos: Record<string, string>
  permiteCombinar?: boolean
  // Todos al mismo precio: nadie paga extra.
  sinRecargo?: boolean
}

export type FilaParte = {
  id: number
  nombre: string
  // De qué categoría se ofrecen productos. Solo del formulario, no se guarda.
  origen?: number
  productos: FilaProducto[]
  // Con valor, la parte la elige el cliente; sin él, viene fija.
  cliente?: FilaCliente
}

type CategoriaCombo = { idCategoria: number; nombre: string }

let siguienteId = 1
const nuevoId = () => siguienteId++

// Sin repetir el nombre de otra parte: "Bebidas", "Bebidas 2".
function nombreLibre(base: string, partes: FilaParte[]) {
  const usados = new Set(partes.map((parte) => parte.nombre.trim().toLowerCase()))
  let nombre = base
  for (let numero = 2; usados.has(nombre.toLowerCase()); numero++) nombre = `${base} ${numero}`
  return nombre
}

// Una parte todavía sin elegir, que ofrece los productos de una categoría.
export function parteVacia(categoria: CategoriaCombo, partes: FilaParte[], nombre = categoria.nombre): FilaParte {
  return { id: nuevoId(), nombre: nombreLibre(nombre, partes), origen: categoria.idCategoria, productos: [] }
}

export const eligeCliente = (cantidad: number): FilaCliente => ({ cantidad, permitidos: null, recargos: {} })

// La parte nueva de una categoría: las bebidas las elige el cliente y las empanadas van por
// docena a elección; el resto viene fijo.
export function parteDe(categoria: CategoriaCombo, partes: FilaParte[], nombre = categoria.nombre): FilaParte {
  const parte = parteVacia(categoria, partes, nombre)
  // Una docena surtida sale lo mismo con cualquier gusto, salvo que se diga otra cosa.
  if (/empanada|factura/i.test(categoria.nombre)) return { ...parte, cliente: { ...eligeCliente(12), sinRecargo: true } }
  return /bebida|gaseosa/i.test(categoria.nombre) ? { ...parte, cliente: eligeCliente(1) } : parte
}

const PRINCIPALES: [RegExp, string, boolean][] = [
  // patrón de la categoría, nombre de la parte, ¿suele llevar papas?
  [/hamburg/i, 'Hamburguesa', true],
  [/pancho/i, 'Pancho', true],
  [/s[aá]ndwich|s[aá]nguche/i, 'Sándwich', true],
  [/lomo/i, 'Lomo', true],
  [/milanesa/i, 'Milanesa', true],
  [/pizza/i, 'Pizza', false],
]

// Lo que se propone al elegir de qué es el combo. Se puede quitar o agregar.
export function plantillaCombo(categoria: CategoriaCombo, categorias: CategoriaCombo[]): FilaParte[] {
  // Las empanadas se venden por docena, a elección.
  if (/empanada|factura/i.test(categoria.nombre)) return [parteDe(categoria, [])]
  const otra = (patron: RegExp) => categorias.find((c) => c.idCategoria !== categoria.idCategoria && patron.test(c.nombre))
  const principal = PRINCIPALES.find(([patron]) => patron.test(categoria.nombre))
  const partes: FilaParte[] = []
  // "Combos" o "Promos" no es algo que se coma: ahí no hay parte principal.
  if (!/combo|promo|bebida/i.test(categoria.nombre)) partes.push(parteVacia(categoria, partes, principal?.[1]))
  const papas = principal?.[2] ? otra(/papa|guarnici|acompa/i) : undefined
  if (papas) partes.push(parteVacia(papas, partes, 'Papas'))
  const bebidas = otra(/bebida|gaseosa/i)
  if (bebidas) partes.push(parteDe(bebidas, partes, 'Bebida'))
  return partes
}

// Entre qué productos elige el cliente.
export function permitidosDe(parte: FilaParte, disponibles: ProductoParaCombo[]) {
  const permitidos = parte.cliente?.permitidos
  return disponibles.filter((p) => permitidos
    ? permitidos.includes(p.idProducto)
    : p.categoria.idCategoria === parte.origen)
}

// Lo que suma un producto más caro que el precio común de la categoría.
export function recargoDe(producto: ProductoParaCombo, origen: number | undefined, disponibles: ProductoParaCombo[]) {
  const precios = disponibles.filter((p) => p.categoria.idCategoria === origen).map((p) => p.precio)
  return precios.length === 0 ? 0 : Math.max(0, Math.round((producto.precio - precioIncluido(precios)) * 100) / 100)
}

// El extra de un producto en una parte que elige el cliente, como se ve en su campo.
export function extraDe(parte: FilaParte, producto: ProductoParaCombo, disponibles: ProductoParaCombo[]) {
  const [primero] = tamanosDe(producto)
  return parte.cliente?.recargos[`${producto.idProducto}:${primero.idVariacion ?? 0}`]
    ?? String(recargoDe(producto, parte.origen, disponibles))
}

// Escribir el extra a mano. En un producto con tamaños, los más grandes suman además su
// diferencia.
export function ponerExtra(parte: FilaParte, producto: ProductoParaCombo, valor: string): FilaParte {
  if (!parte.cliente) return parte
  const recargos = { ...parte.cliente.recargos }
  tamanosDe(producto).forEach((tamano, indice) => {
    recargos[`${producto.idProducto}:${tamano.idVariacion ?? 0}`] = indice === 0 ? valor : String(Number(valor) + tamano.sugerido)
  })
  return { ...parte, cliente: { ...parte.cliente, recargos } }
}

// Tildar o destildar. Si quedan todos los de la categoría, vuelve a ser "toda la categoría".
export function alternarPermitido(parte: FilaParte, idProducto: number, disponibles: ProductoParaCombo[]): FilaParte {
  if (!parte.cliente) return parte
  const actuales = permitidosDe(parte, disponibles).map((p) => p.idProducto)
  const nuevos = actuales.includes(idProducto) ? actuales.filter((id) => id !== idProducto) : [...actuales, idProducto]
  const categoria = disponibles.filter((p) => p.categoria.idCategoria === parte.origen).map((p) => p.idProducto)
  const todos = categoria.length === nuevos.length && categoria.every((id) => nuevos.includes(id))
  return { ...parte, cliente: { ...parte.cliente, permitidos: todos ? null : nuevos } }
}

// En una línea, qué lleva la parte.
export function resumenParte(parte: FilaParte, disponibles: ProductoParaCombo[]) {
  if (parte.cliente) {
    const cuantos = permitidosDe(parte, disponibles).length
    if (cuantos === 0) return 'Sin elegir'
    return `El cliente elige ${parte.cliente.cantidad}${parte.cliente.permitidos ? ` entre ${cuantos}` : ''}`
  }
  const fijos = parte.productos.flatMap((fila) => {
    const nombre = disponibles.find((p) => p.idProducto === fila.idProducto)?.nombre
    return nombre && fila.cantidad > 0 ? [fila.cantidad > 1 ? `${fila.cantidad} × ${nombre}` : nombre] : []
  })
  return fijos.join(', ') || 'Sin elegir'
}

// Los tamaños de un producto con lo que suma cada uno. El más barato viene incluido.
export function tamanosDe(producto: ProductoParaCombo) {
  if (producto.variaciones.length === 0) return [{ idVariacion: null, nombre: null, sugerido: 0 }]
  const base = Math.min(...producto.variaciones.map((v) => v.precioAdicional))
  return producto.variaciones.map((v) => ({
    idVariacion: v.idVariacion, nombre: v.nombre, sugerido: Math.round((v.precioAdicional - base) * 100) / 100,
  }))
}

export function partesIniciales(grupos: GrupoDefinido[] = [], disponibles: ProductoParaCombo[] = []): FilaParte[] {
  const partes: FilaParte[] = []
  for (const grupo of grupos) {
    const ids = [...new Set(grupo.opciones.map((o) => o.idProducto))]
    const origen = grupo.idCategoria ?? disponibles.find((p) => p.idProducto === ids[0])?.categoria.idCategoria
    if (grupo.idCategoria) {
      const cliente = { ...eligeCliente(grupo.cantidad), ...(grupo.sinRecargo ? { sinRecargo: true } : {}) }
      partes.push({ id: nuevoId(), nombre: grupo.nombre, origen, productos: [], cliente })
    } else if (ids.length > 1 || grupo.permiteCombinar) {
      partes.push({
        id: nuevoId(), nombre: grupo.nombre, origen, productos: [],
        cliente: {
          cantidad: grupo.cantidad, permitidos: ids,
          recargos: Object.fromEntries(grupo.opciones.map((o) => [`${o.idProducto}:${o.idVariacion ?? 0}`, String(o.recargo)])),
          ...(grupo.permiteCombinar ? { permiteCombinar: true } : {}),
          ...(grupo.opciones.every((o) => o.recargo === 0) ? { sinRecargo: true } : {}),
        },
      })
    } else {
      // "Hamburguesa" y "Hamburguesa 2" de la misma categoría vuelven a una sola tarjeta.
      const base = grupo.nombre.replace(/ \d+$/, '')
      let parte = origen === undefined ? undefined : partes.find((p) => !p.cliente && p.origen === origen && p.nombre === base)
      if (!parte) partes.push(parte = { id: nuevoId(), nombre: grupo.nombre, origen, productos: [] })
      parte.productos.push({
        idProducto: ids[0], cantidad: grupo.cantidad,
        recargos: Object.fromEntries(grupo.opciones.map((o) => [o.idVariacion ?? 0, String(o.recargo)])),
      })
    }
  }
  return partes
}

// Las opciones de una parte que elige el cliente.
function opcionesCliente(parte: FilaParte, cliente: FilaCliente, disponibles: ProductoParaCombo[]) {
  const permitidos = permitidosDe(parte, disponibles)
  // Entre varios gustos no se eligen tamaños: va la unidad.
  const soloUnidad = cliente.cantidad > 1 && permitidos.length > 1
  return permitidos.flatMap((producto) => tamanosDe(producto).slice(0, soloUnidad ? 1 : undefined).map((tamano, indice) => ({
    idProducto: producto.idProducto,
    idVariacion: tamano.idVariacion,
    // "Todos al mismo precio" quita la diferencia entre productos, no la de tamaños. Con
    // uno solo no hay nada que elegir: viene incluido.
    recargo: cliente.sinRecargo ? tamano.sugerido : Number(cliente.recargos[`${producto.idProducto}:${tamano.idVariacion ?? 0}`]
      ?? (permitidos.length > 1 ? recargoDe(producto, parte.origen, disponibles) : 0) + tamano.sugerido),
    predeterminada: permitidos.length === 1 && tamano.idVariacion !== null && indice === 0,
  })))
}

// Lo que se manda a la API. Un producto que ya no está disponible para combos se descarta.
export function partesParaGuardar(partes: FilaParte[], disponibles: ProductoParaCombo[]): GrupoDefinido[] {
  const grupos: GrupoDefinido[] = []
  for (const parte of partes) {
    let numero = 1
    const agregar = (grupo: Omit<GrupoDefinido, 'nombre'>) => {
      const usados = new Set(grupos.map((g) => g.nombre.toLowerCase()))
      let nombre = parte.nombre.trim()
      while (usados.has(nombre.toLowerCase())) nombre = `${parte.nombre.trim()} ${++numero}`
      grupos.push({ nombre, ...grupo })
    }
    const { cliente } = parte
    if (cliente) {
      const combinar = cliente.permiteCombinar === true && cliente.cantidad === 1
      // Toda la categoría y sin tamaños para elegir: los productos nuevos entran solos.
      const abierta = !cliente.permitidos && !combinar && parte.origen !== undefined
        && (cliente.cantidad > 1 || permitidosDe(parte, disponibles).every((p) => p.variaciones.length <= 1))
        // Los extras escritos a mano solo se pueden guardar producto por producto.
        && (cliente.sinRecargo === true || Object.keys(cliente.recargos).length === 0)
      agregar(abierta
        ? { cantidad: cliente.cantidad, idCategoria: parte.origen, ...(cliente.sinRecargo ? { sinRecargo: true } : {}), opciones: [] }
        : { cantidad: cliente.cantidad, ...(combinar ? { permiteCombinar: true } : {}), opciones: opcionesCliente(parte, cliente, disponibles) })
      continue
    }
    for (const fila of parte.productos) {
      const producto = disponibles.find((p) => p.idProducto === fila.idProducto)
      if (!producto || fila.cantidad < 1) continue
      agregar({
        cantidad: fila.cantidad,
        opciones: tamanosDe(producto).map((tamano, indice) => ({
          idProducto: fila.idProducto,
          idVariacion: tamano.idVariacion,
          recargo: Number(fila.recargos[tamano.idVariacion ?? 0] || tamano.sugerido),
          predeterminada: tamano.idVariacion !== null && indice === 0,
        })),
      })
    }
  }
  return grupos
}

// Lo que falta para poder guardar el combo, o null si está completo.
export function errorDePartes(partes: FilaParte[], disponibles: ProductoParaCombo[]) {
  if (partes.length === 0) return 'Agregá qué incluye el combo.'
  for (const parte of partes) {
    const grupos = partesParaGuardar([parte], disponibles)
    if (grupos.length === 0 || resumenParte(parte, disponibles) === 'Sin elegir') {
      return `Elegí qué lleva «${parte.nombre}» o quitalo.`
    }
    if (grupos.some((g) => g.opciones.length > MAX_OPCIONES_GRUPO)) return `«${parte.nombre}» tiene demasiadas opciones. Destildá algunas.`
  }
  if (partesParaGuardar(partes, disponibles).length > MAX_GRUPOS_COMBO) return `Un combo admite hasta ${MAX_GRUPOS_COMBO} cosas distintas.`
  return null
}
