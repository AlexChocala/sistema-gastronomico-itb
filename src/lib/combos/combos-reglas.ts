// Reglas de los combos. Un combo es un producto con partes ("Papas", "Bebidas", "Sabores");
// por defecto hay que elegir exactamente `cantidad` unidades entre sus opciones:
//   cantidad 1 y una sola opción   → viene incluida, no se elige.
//   cantidad 1 y varias opciones   → se elige una.
//   cantidad mayor que 1           → se reparten las unidades, y se puede repetir.
//   permiteCombinar (cantidad 1)   → uno o varios productos, una unidad y un tamaño de cada uno.
// Funciones puras, sin base ni servidor: las usan la carta, el carrito y la API, que es la
// que decide.

export const MAX_GRUPOS_COMBO = 8
export const MAX_OPCIONES_GRUPO = 30
export const MAX_UNIDADES_GRUPO = 24
export const MAX_NOMBRE_GRUPO = 60
const MAX_RECARGO = 100_000_000

export type OpcionCombo = {
  idOpcion: number
  idProducto: number
  idVariacion: number | null
  // "Papas fritas (Chicas)": solo para mostrar.
  nombre: string
  // Por separado, para elegir primero el producto y después el tamaño.
  producto?: string
  tamano?: string | null
  // Se suma al precio del combo por cada unidad elegida.
  recargo: number
  predeterminada: boolean
}

export type GrupoCombo = { idGrupo: number; nombre: string; cantidad: number; permiteCombinar?: boolean; opciones: OpcionCombo[] }

// Lo elegido: cuántas unidades de cada opción. Las que no se eligen no van.
export type EleccionCombo = { idOpcion: number; cantidad: number }

export type ComponenteCombo = {
  nombreGrupo: string
  idProducto: number
  idVariacion: number | null
  nombre: string
  cantidad: number
  recargo: number
}

export class ErrorCombo extends Error {}

const redondear = (valor: number) => Math.round(valor * 100) / 100

// Cuando el cliente elige, el combo incluye el precio más común (si empatan, el menor).
export function precioIncluido(precios: number[]) {
  const veces = new Map<number, number>()
  for (const precio of precios) veces.set(precio, (veces.get(precio) ?? 0) + 1)
  return [...veces].sort(([precioA, a], [precioB, b]) => b - a || precioA - precioB)[0][0]
}

// "Papas fritas (Chicas)". "Unidad" no se aclara: "6 × Humita".
export function nombreOpcion(producto: string, variacion: string | null) {
  return variacion && variacion.trim().toLowerCase() !== 'unidad' ? `${producto} (${variacion})` : producto
}

// Un componente de un pedido, para Cocina, tickets y la confirmación: "6 × Empanada de carne".
export function textoComponente(cantidad: number, nombre: string) {
  return cantidad > 1 ? `${cantidad} × ${nombre}` : nombre
}

// Con una sola opción no hay nada que elegir.
export function esParteFija(grupo: GrupoCombo) {
  return grupo.opciones.length === 1
}

export function unidadesElegidas(grupo: GrupoCombo, elecciones: EleccionCombo[]) {
  return grupo.opciones.reduce(
    (suma, opcion) => suma + (elecciones.find((e) => e.idOpcion === opcion.idOpcion)?.cantidad ?? 0),
    0,
  )
}

// Con qué abre la ventana: lo incluido y lo marcado de antemano. Lo demás queda sin elegir,
// para que nadie reciba algo que no eligió.
export function eleccionesIniciales(grupos: GrupoCombo[]): EleccionCombo[] {
  return grupos.flatMap((grupo) => {
    const opcion = esParteFija(grupo) ? grupo.opciones[0] : grupo.opciones.find((o) => o.predeterminada)
    return opcion ? [{ idOpcion: opcion.idOpcion, cantidad: grupo.cantidad }] : []
  })
}

// Cambiar un tamaño conserva los otros productos elegidos cuando se permite combinar.
export function cambiarEleccionCombo(grupo: GrupoCombo, elecciones: EleccionCombo[], idOpcion: number, seleccionar = true) {
  const opcion = grupo.opciones.find(item => item.idOpcion === idOpcion)
  if (!opcion) return elecciones
  const reemplazadas = new Set(grupo.opciones
    .filter(item => !grupo.permiteCombinar || item.idProducto === opcion.idProducto)
    .map(item => item.idOpcion))
  const resto = elecciones.filter(item => !reemplazadas.has(item.idOpcion))
  return seleccionar ? [...resto, { idOpcion, cantidad: 1 }] : resto
}

// La primera parte que falta completar, o null si el combo está listo.
export function partePendiente(grupos: GrupoCombo[], elecciones: EleccionCombo[]) {
  for (const grupo of grupos) {
    if (esParteFija(grupo)) continue
    const elegidas = unidadesElegidas(grupo, elecciones)
    const faltan = grupo.permiteCombinar ? Math.max(0, 1 - elegidas) : grupo.cantidad - elegidas
    if (faltan !== 0) return { grupo, faltan }
  }
  return null
}

// Valida lo elegido contra las partes vigentes y devuelve lo que se vende. Las partes fijas
// se completan solas, vengan o no.
export function resolverCombo(grupos: GrupoCombo[], elecciones: EleccionCombo[]) {
  if (!Array.isArray(elecciones) || elecciones.length > MAX_GRUPOS_COMBO * MAX_OPCIONES_GRUPO) {
    throw new ErrorCombo('Hay un combo del pedido con datos inválidos.')
  }
  const vistas = new Set<number>()
  const conocidas = new Set(grupos.flatMap((grupo) => grupo.opciones.map((opcion) => opcion.idOpcion)))
  for (const eleccion of elecciones) {
    if (typeof eleccion !== 'object' || eleccion === null || Array.isArray(eleccion)
      || Object.keys(eleccion).some(campo => !['idOpcion', 'cantidad'].includes(campo))) {
      throw new ErrorCombo('Hay un combo del pedido con datos inválidos.')
    }
    const { idOpcion, cantidad } = eleccion
    if (!conocidas.has(idOpcion) || vistas.has(idOpcion) || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_UNIDADES_GRUPO) {
      throw new ErrorCombo('Alguna opción del combo ya no está disponible. Volvé a elegirlo.')
    }
    vistas.add(idOpcion)
  }

  const componentes: ComponenteCombo[] = grupos.flatMap((grupo) => {
    if (grupo.opciones.length === 0) throw new ErrorCombo(`El combo no tiene opciones disponibles en "${grupo.nombre}".`)
    if (grupo.permiteCombinar && grupo.cantidad !== 1) {
      throw new ErrorCombo('La selección de varios productos solo admite una unidad de cada uno.')
    }
    if (esParteFija(grupo)) {
      const recibida = elecciones.find(item => item.idOpcion === grupo.opciones[0].idOpcion)
      if (recibida && recibida.cantidad !== grupo.cantidad) {
        throw new ErrorCombo(`En "${grupo.nombre}" hay que elegir ${grupo.cantidad}.`)
      }
    }
    const elegidas = grupo.opciones.map((opcion) => ({
      opcion,
      cantidad: esParteFija(grupo)
        ? grupo.cantidad
        : elecciones.find((e) => e.idOpcion === opcion.idOpcion)?.cantidad ?? 0,
    })).filter((elegida) => elegida.cantidad > 0)
    const total = elegidas.reduce((suma, elegida) => suma + elegida.cantidad, 0)
    if (grupo.permiteCombinar) {
      const productos = new Set(elegidas.map(item => item.opcion.idProducto))
      if (total === 0) throw new ErrorCombo(`En "${grupo.nombre}" elegí al menos un producto.`)
      if (elegidas.some(item => item.cantidad !== 1) || productos.size !== elegidas.length) {
        throw new ErrorCombo(`En "${grupo.nombre}" elegí una sola unidad y un solo tamaño de cada producto.`)
      }
    } else if (total !== grupo.cantidad) {
      throw new ErrorCombo(`En "${grupo.nombre}" hay que elegir ${grupo.cantidad}.`)
    }
    return elegidas.map(({ opcion, cantidad }) => ({
      nombreGrupo: grupo.nombre,
      idProducto: opcion.idProducto,
      idVariacion: opcion.idVariacion,
      nombre: opcion.nombre,
      cantidad,
      recargo: opcion.recargo,
    }))
  })

  return {
    componentes,
    recargo: redondear(componentes.reduce((suma, c) => suma + c.recargo * c.cantidad, 0)),
  }
}

// Lo que lleva un combo ya completo, como texto. Vacío si no es un combo o falta elegir.
export function textosCombo(grupos: GrupoCombo[], elecciones: EleccionCombo[]) {
  if (grupos.length === 0 || partePendiente(grupos, elecciones)) return []
  return resolverCombo(grupos, elecciones).componentes.map((c) => textoComponente(c.cantidad, c.nombre))
}

// Identifica lo elegido, sin importar el orden: dos combos iguales comparten línea.
export function claveElecciones(elecciones: EleccionCombo[]) {
  return [...elecciones]
    .sort((a, b) => a.idOpcion - b.idOpcion)
    .map((e) => `${e.idOpcion}x${e.cantidad}`)
    .join(',')
}

// ---- Carga del combo en el panel ----

export type GrupoDefinido = {
  nombre: string
  cantidad: number
  // Surtido: vale cualquier producto de esta categoría y no se cargan opciones.
  idCategoria?: number | null
  // Solo en una parte surtida: todos al mismo precio, sin extras.
  sinRecargo?: boolean
  permiteCombinar?: boolean
  opciones: { idProducto: number; idVariacion: number | null; recargo: number; predeterminada: boolean }[]
}

const idPositivo = (valor: unknown): valor is number => typeof valor === 'number' && Number.isInteger(valor) && valor > 0 && valor <= 2147483647

// Revisa la forma de las partes que manda el formulario de productos. Que los productos y
// tamaños existan (y no sean otro combo) lo revisa el servidor contra la base.
export function validarDefinicionCombo(valor: unknown): GrupoDefinido[] {
  if (!Array.isArray(valor) || valor.length > MAX_GRUPOS_COMBO) {
    throw new ErrorCombo(`Un combo puede tener hasta ${MAX_GRUPOS_COMBO} partes.`)
  }
  const nombres = new Set<string>()
  return valor.map((grupo) => {
    if (typeof grupo !== 'object' || grupo === null || Array.isArray(grupo)
      || Object.keys(grupo).some(campo => !['nombre', 'cantidad', 'permiteCombinar', 'idCategoria', 'sinRecargo', 'opciones'].includes(campo))) {
      throw new ErrorCombo('Hay una parte del combo con datos inválidos.')
    }
    if ('permiteCombinar' in grupo && typeof grupo.permiteCombinar !== 'boolean') {
      throw new ErrorCombo('Permitir combinar debe ser verdadero o falso.')
    }
    if ('sinRecargo' in grupo && typeof grupo.sinRecargo !== 'boolean') {
      throw new ErrorCombo('Todos al mismo precio debe ser verdadero o falso.')
    }
    const permiteCombinar = grupo.permiteCombinar === true
    const nombre = typeof grupo?.nombre === 'string' ? grupo.nombre.trim() : ''
    if (!nombre || nombre.length > MAX_NOMBRE_GRUPO) {
      throw new ErrorCombo(`Cada parte necesita un nombre de hasta ${MAX_NOMBRE_GRUPO} caracteres.`)
    }
    if (nombres.has(nombre.toLowerCase())) throw new ErrorCombo(`Hay dos partes que se llaman "${nombre}".`)
    nombres.add(nombre.toLowerCase())
    const { cantidad, opciones } = grupo
    if (!idPositivo(cantidad) || cantidad > MAX_UNIDADES_GRUPO) {
      throw new ErrorCombo(`En "${nombre}", la cantidad a elegir va de 1 a ${MAX_UNIDADES_GRUPO}.`)
    }
    if (permiteCombinar && cantidad !== 1) {
      throw new ErrorCombo('Para elegir varios productos, la cantidad debe ser 1 por producto.')
    }
    const idCategoria = grupo.idCategoria ?? null
    if (idCategoria !== null) {
      if (!idPositivo(idCategoria) || (Array.isArray(opciones) && opciones.length > 0) || permiteCombinar) {
        throw new ErrorCombo(`"${nombre}" tiene que ser de una categoría o de productos elegidos, no de las dos cosas.`)
      }
      return { nombre, cantidad, idCategoria, ...(grupo.sinRecargo === true ? { sinRecargo: true } : {}), opciones: [] }
    }
    if (!Array.isArray(opciones) || opciones.length === 0 || opciones.length > MAX_OPCIONES_GRUPO) {
      throw new ErrorCombo(`"${nombre}" necesita entre 1 y ${MAX_OPCIONES_GRUPO} opciones.`)
    }
    const repetidas = new Set<string>()
    const limpias = opciones.map((opcion) => {
      if (typeof opcion !== 'object' || opcion === null || Array.isArray(opcion)
        || Object.keys(opcion).some(campo => !['idProducto', 'idVariacion', 'recargo', 'predeterminada'].includes(campo))
        || ('predeterminada' in opcion && typeof opcion.predeterminada !== 'boolean')) {
        throw new ErrorCombo('Hay una opción del combo con datos inválidos.')
      }
      const idVariacion = opcion?.idVariacion ?? null
      const recargo = opcion?.recargo ?? 0
      if (!idPositivo(opcion?.idProducto) || (idVariacion !== null && !idPositivo(idVariacion))) {
        throw new ErrorCombo(`Hay una opción inválida en "${nombre}".`)
      }
      if (typeof recargo !== 'number' || !Number.isFinite(recargo) || recargo < 0 || recargo > MAX_RECARGO) {
        throw new ErrorCombo(`El recargo de cada opción tiene que ser cero o más ("${nombre}").`)
      }
      const clave = `${opcion.idProducto}-${idVariacion ?? ''}`
      if (repetidas.has(clave)) throw new ErrorCombo(`Hay una opción repetida en "${nombre}".`)
      repetidas.add(clave)
      return {
        idProducto: opcion.idProducto as number, idVariacion: idVariacion as number | null,
        recargo: redondear(recargo), predeterminada: opcion.predeterminada === true,
      }
    })
    if (limpias.filter((opcion) => opcion.predeterminada).length > 1) {
      throw new ErrorCombo(`En "${nombre}" solo puede haber una opción marcada de antemano.`)
    }
    return { nombre, cantidad, ...(permiteCombinar ? { permiteCombinar: true } : {}), opciones: limpias }
  })
}
