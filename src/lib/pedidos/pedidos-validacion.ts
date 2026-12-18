import { recargoDeliveryValido } from '@/lib/sucursales/radio-delivery'
// Validación de los pedidos: el que hace un cliente desde el menú digital (POST
// /api/pedidos), el que carga Caja (POST /api/pedidos/caja) y las acciones del personal
// sobre un pedido (PATCH /api/pedidos/{id}).
// Sin imports de servidor: los formularios pueden usarla para avisar antes, pero la que
// decide es la API. Nunca se reciben precios ni el origen del pedido: los pone el servidor.
//
// Datos de contacto según el pedido (acordado con el negocio):
//   Pedido             Celular      Dirección    Indicaciones
//   online + retiro    obligatorio  no se pide   no se pide
//   online + delivery  obligatorio  obligatoria  opcional
//   caja + retiro      no se pide   no se pide   no se pide
//   caja + delivery    obligatorio  obligatoria  opcional
// La localidad de delivery sigue la regla de la sucursal (ver pedidos-online): si tiene
// zonas cargadas es obligatoria y tiene que ser una de ellas.

import { ACCIONES_ESTADO, ESTADOS_PEDIDO, type AccionEstado, type EstadoPedido } from './pedidos-estados'
import { idValido, whatsappValido } from '@/lib/sucursales/sucursales-validacion'
import { MENSAJE_DIRECCION_COMPLETA, separarDireccion } from '@/lib/sucursales/radio-delivery'
import { MENSAJE_PIN, pinValido } from '@/lib/caja/pin-formato'
import {
  MAX_GRUPOS_COMBO, MAX_OPCIONES_GRUPO, MAX_UNIDADES_GRUPO, claveElecciones, type EleccionCombo,
} from '@/lib/combos/combos-reglas'

// PIN de quien cobra o hace la acción. Puede faltar (null): en modo emprendedor el
// administrador no usa PIN. Si falta cuando hace falta, lo rechaza identificarPorPin.
function pinOpcional(valor: unknown): string | null {
  if (valor === undefined || valor === null || valor === '') return null
  if (!pinValido(valor)) throw new ErrorPedido(400, MENSAJE_PIN)
  return valor
}

export class ErrorPedido extends Error {
  constructor(public estado: number, mensaje: string, public extra: Record<string, unknown> = {}) {
    super(mensaje)
  }
}

export const MIN_NOMBRE_CLIENTE = 2
export const MAX_NOMBRE_CLIENTE = 40
export const DIGITOS_TELEFONO = 10
export const MIN_DIRECCION = 5
export const MAX_DIRECCION = 200
export const MAX_CANTIDAD_ITEM = 20
export const MAX_ITEMS_PEDIDO = 50
export const MAX_EXTRAS_ITEM = 10
export const MAX_REFERENCIAS = 200
export const MAX_ACLARACION = 200
// La aclaración de un solo producto es más corta que la general del pedido.
export const MAX_ACLARACION_ITEM = 100
export const MENSAJE_ACLARACION_ITEM = `La aclaración de cada producto puede tener hasta ${MAX_ACLARACION_ITEM} caracteres.`

export const MENSAJE_SUCURSAL_NO_DISPONIBLE = 'Esta sucursal no existe o no está disponible.'
export const MENSAJE_TELEFONO =
  'Ingresá tu celular con código de área, sin 0 ni 15 (10 números). Ej: 1123493023.'
// Las mismas reglas, redactadas para el personal (Caja y Pedidos).
export const MENSAJE_TELEFONO_CLIENTE =
  'Ingresá el celular del cliente con código de área, sin 0 ni 15 (10 números). Ej: 1123493023.'
export const MENSAJE_NOMBRE =
  `Ingresá tu nombre: solo letras, entre ${MIN_NOMBRE_CLIENTE} y ${MAX_NOMBRE_CLIENTE} caracteres.`
export const MENSAJE_NOMBRE_CLIENTE = `El nombre del cliente debe tener entre 1 y ${MAX_NOMBRE_CLIENTE} caracteres.`

// Nombre del cliente en la carta online: letras (con tildes y ñ), espacios, apóstrofo y
// guion, para nombres como "D'Angelo" o "María-José". Empieza con una letra.
const PATRON_NOMBRE = /^\p{L}[\p{L} '’-]*$/u

export function nombreClienteValido(nombre: string) {
  const limpio = nombre.trim()
  return limpio.length >= MIN_NOMBRE_CLIENTE && limpio.length <= MAX_NOMBRE_CLIENTE && PATRON_NOMBRE.test(limpio)
}

// Mientras se escribe, los formularios descartan lo que no puede ir: así no se llega
// a escribir un número en el nombre ni una letra en el celular.
export function filtrarNombreEscrito(texto: string) {
  return texto.replace(/[^\p{L} '’-]/gu, '').slice(0, MAX_NOMBRE_CLIENTE)
}

export function filtrarTelefonoEscrito(texto: string) {
  return texto.replace(/\D/g, '').slice(0, DIGITOS_TELEFONO)
}
export const MENSAJE_DIRECCION = `Indicá la dirección de entrega (entre ${MIN_DIRECCION} y ${MAX_DIRECCION} caracteres).`
export const MENSAJE_REFERENCIAS = `Las indicaciones para el repartidor pueden tener hasta ${MAX_REFERENCIAS} caracteres.`
export const MENSAJE_ACLARACION = `La aclaración para la cocina puede tener hasta ${MAX_ACLARACION} caracteres.`

export type TipoEntregaOnline = 'retiro' | 'delivery'
export type MetodoPagoOnline = 'efectivo' | 'transferencia'

// Una línea es una combinación: producto + variación (si tiene) + extras. El mismo
// producto puede venir en varias líneas si la combinación cambia. Los extras llegan
// ordenados de menor a mayor (así la combinación se compara sin importar el orden).
export type ItemPedidoOnline = {
  idProducto: number
  cantidad: number
  idVariacion: number | null
  extras: number[]
  // Solo cuando se escribió algo.
  aclaracion?: string
  // Solo en combos: cuántas unidades de cada opción (ver lib/combos/combos-reglas).
  combo?: EleccionCombo[]
}

// Forma de lo elegido en un combo. Que complete cada parte lo revisa el servidor.
function validarEleccionesCombo(valor: unknown): EleccionCombo[] {
  const mensaje = 'Hay un combo del pedido con datos inválidos.'
  if (valor === undefined || valor === null) return []
  if (!Array.isArray(valor) || valor.length > MAX_GRUPOS_COMBO * MAX_OPCIONES_GRUPO) throw new ErrorPedido(400, mensaje)
  const vistas = new Set<number>()
  return valor.map((eleccion) => {
    if (typeof eleccion !== 'object' || eleccion === null || Array.isArray(eleccion)
      || Object.keys(eleccion).some(campo => !['idOpcion', 'cantidad'].includes(campo))) throw new ErrorPedido(400, mensaje)
    const { idOpcion, cantidad } = eleccion as Record<string, unknown>
    if (!idValido(idOpcion) || vistas.has(idOpcion) || typeof cantidad !== 'number'
      || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_UNIDADES_GRUPO) {
      throw new ErrorPedido(400, mensaje)
    }
    vistas.add(idOpcion)
    return { idOpcion, cantidad }
  })
}

// Deja la aclaración de un producto como se guarda: sin saltos de línea ni espacios de más.
export function normalizarAclaracionItem(texto: string) {
  return texto.replace(/\s+/g, ' ').trim()
}

// Identifica la combinación de una línea: "idProducto|idVariacion o -|extras ordenados", más
// la aclaración si tiene (así "sin cebolla" y "completa" quedan en líneas distintas).
// Es la misma clave que usa el carrito del menú digital (lib/pedidos/carrito.ts).
export function claveCombinacion(
  idProducto: number, idVariacion: number | null, extras: number[], aclaracion = '', combo: EleccionCombo[] = [],
) {
  const base = `${idProducto}|${idVariacion ?? '-'}|${[...extras].sort((a, b) => a - b).join(',')}`
  const nota = normalizarAclaracionItem(aclaracion).toLowerCase()
  const elegido = combo.length > 0 ? `|combo:${claveElecciones(combo)}` : ''
  return `${nota ? `${base}|${nota}` : base}${elegido}`
}

export type PedidoOnlineValidado = {
  slugSucursal: string
  cliente: { nombre: string; telefono: string }
  tipoEntrega: TipoEntregaOnline
  // Solo en delivery; en retiro siempre null (lo que venga se ignora).
  direccion: string | null
  idLocalidad: number | null
  // Ubicación firmada de la sugerencia elegida (ver ubicacion-firmada.ts). Null = se
  // ubica la dirección escrita.
  ubicacion: string | null
  referencias: string | null
  metodoPago: MetodoPagoOnline
  // Para la cocina, de todo el pedido ("2 sin cebolla, la otra completa"). Vacía = null.
  aclaracion: string | null
  items: ItemPedidoOnline[]
  recargoDeliveryAceptado: number | null
}

// Se aceptan espacios, guiones o paréntesis al escribir; se guardan solo los dígitos.
export function digitosTelefono(texto: string) {
  return texto.trim().replace(/[\s\-()]/g, '')
}

// Indicaciones para el repartidor: opcionales; vacías = null. Devuelve undefined si no
// son válidas (tipo o largo), para que cada llamador elija el error.
export function limpiarReferencias(valor: unknown): string | null | undefined {
  return limpiarTextoOpcional(valor, MAX_REFERENCIAS)
}

// Aclaración para la cocina: misma regla que las indicaciones (opcional, vacía = null).
export function limpiarAclaracion(valor: unknown): string | null | undefined {
  return limpiarTextoOpcional(valor, MAX_ACLARACION)
}

function limpiarTextoOpcional(valor: unknown, maximo: number): string | null | undefined {
  if (valor === undefined || valor === null) return null
  if (typeof valor !== 'string') return undefined
  const texto = valor.trim()
  if (texto.length > maximo) return undefined
  return texto || null
}

// La ubicación firmada que acompaña a una dirección elegida de las sugerencias. Su firma
// la revisa el servidor al cotizar; acá solo se controla la forma.
const MAX_UBICACION = 2000
function validarUbicacion(valor: unknown): string | null {
  if (valor === undefined || valor === null) return null
  if (typeof valor !== 'string' || !valor || valor.length > MAX_UBICACION) throw new ErrorPedido(400, 'Volvé a elegir la dirección de la lista.')
  return valor
}

function validarAclaracion(valor: unknown): string | null {
  const aclaracion = limpiarAclaracion(valor)
  if (aclaracion === undefined) throw new ErrorPedido(400, MENSAJE_ACLARACION)
  return aclaracion
}

export type CampoDelivery = 'telefono' | 'direccion' | 'idLocalidad' | 'referencias'

// Revisión campo por campo de los datos de un delivery cargado por el personal, con los
// mismos mensajes que la API. La usan Caja y "Cambiar a delivery" para avisar antes y
// deshabilitar el botón; el servidor valida igual con validarDatosDelivery.
export function erroresDatosDelivery(
  datos: { telefono: string; direccion: string; idLocalidad: string; referencias: string; ubicacion?: string },
): Partial<Record<CampoDelivery, string>> {
  const errores: Partial<Record<CampoDelivery, string>> = {}
  if (!whatsappValido(digitosTelefono(datos.telefono))) errores.telefono = MENSAJE_TELEFONO_CLIENTE
  const direccion = datos.direccion.trim()
  if (direccion.length < MIN_DIRECCION || direccion.length > MAX_DIRECCION) errores.direccion = MENSAJE_DIRECCION
  else if (!datos.ubicacion && !datos.idLocalidad && !separarDireccion(direccion)) errores.direccion = MENSAJE_ELEGIR_DIRECCION
  if (limpiarReferencias(datos.referencias) === undefined) errores.referencias = MENSAJE_REFERENCIAS
  return errores
}

export const MENSAJE_ELEGIR_DIRECCION = 'Elegí la localidad y después la dirección de la lista.'

export type DatosDeliveryValidados = {
  telefono: string
  direccion: string
  idLocalidad: number | null
  ubicacion: string | null
  referencias: string | null
  recargoDeliveryAceptado: number
}

// Datos de entrega de un delivery cargado por el personal (alta en Caja o cambio de
// retiro a delivery). Sin localidad seleccionada se exige la dirección completa.
function validarDatosDelivery(datos: Record<string, unknown>): DatosDeliveryValidados {
  if (typeof datos.telefono !== 'string') throw new ErrorPedido(400, MENSAJE_TELEFONO_CLIENTE)
  const telefono = digitosTelefono(datos.telefono)
  if (!whatsappValido(telefono)) throw new ErrorPedido(400, MENSAJE_TELEFONO_CLIENTE)
  const direccion = typeof datos.direccion === 'string' ? datos.direccion.trim() : ''
  if (direccion.length < MIN_DIRECCION || direccion.length > MAX_DIRECCION) throw new ErrorPedido(400, MENSAJE_DIRECCION)
  let idLocalidad: number | null = null
  if (datos.idLocalidad !== undefined && datos.idLocalidad !== null) {
    if (!idValido(datos.idLocalidad)) throw new ErrorPedido(400, 'Elegí una localidad válida.')
    idLocalidad = datos.idLocalidad
  }
  const referencias = limpiarReferencias(datos.referencias)
  const ubicacion = validarUbicacion(datos.ubicacion)
  if (!ubicacion && idLocalidad === null && !separarDireccion(direccion)) throw new ErrorPedido(400, MENSAJE_DIRECCION_COMPLETA)
  if (referencias === undefined) throw new ErrorPedido(400, MENSAJE_REFERENCIAS)
  return { telefono, direccion, idLocalidad, ubicacion, referencias, recargoDeliveryAceptado: validarRecargoAceptado(datos.recargoDeliveryAceptado) }
}

function objeto(valor: unknown, mensaje: string) {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) throw new ErrorPedido(400, mensaje)
  return valor as Record<string, unknown>
}

// Campos desconocidos se rechazan en todos los niveles: así un cliente no puede colar
// precios, estados u origen aunque el servidor igual los ignoraría.
function soloCampos(datos: Record<string, unknown>, permitidos: string[], mensaje: string) {
  if (Object.keys(datos).some((campo) => !permitidos.includes(campo))) throw new ErrorPedido(400, mensaje)
}

function validarCliente(valor: unknown) {
  const cliente = objeto(valor, 'Completá tus datos de contacto.')
  soloCampos(cliente, ['nombre', 'telefono'], 'Los datos de contacto tienen campos que no se reconocen.')
  if (typeof cliente.nombre !== 'string' || !nombreClienteValido(cliente.nombre)) {
    throw new ErrorPedido(400, MENSAJE_NOMBRE)
  }
  if (typeof cliente.telefono !== 'string') throw new ErrorPedido(400, MENSAJE_TELEFONO)
  // Misma regla que el WhatsApp de las sucursales: se guardan solo los dígitos.
  const telefono = digitosTelefono(cliente.telefono)
  if (!whatsappValido(telefono)) throw new ErrorPedido(400, MENSAJE_TELEFONO)
  return { nombre: cliente.nombre.trim(), telefono }
}

function validarItems(valor: unknown): ItemPedidoOnline[] {
  if (!Array.isArray(valor) || valor.length === 0) throw new ErrorPedido(400, 'Agregá al menos un producto al pedido.')
  if (valor.length > MAX_ITEMS_PEDIDO) {
    throw new ErrorPedido(400, `El pedido puede tener hasta ${MAX_ITEMS_PEDIDO} productos distintos.`)
  }
  const vistos = new Set<string>()
  return valor.map((elemento) => {
    const item = objeto(elemento, 'Hay un producto del pedido con datos inválidos.')
    soloCampos(
      item,
      ['idProducto', 'cantidad', 'idVariacion', 'extras', 'aclaracion', 'combo'],
      'Hay un producto del pedido con campos que no se reconocen.',
    )
    if (!idValido(item.idProducto)) throw new ErrorPedido(400, 'Hay un producto del pedido con datos inválidos.')
    const { cantidad } = item
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD_ITEM) {
      throw new ErrorPedido(400, `La cantidad de cada producto tiene que ser un número entero entre 1 y ${MAX_CANTIDAD_ITEM}.`)
    }
    // Sin variación = null. Si el producto la exige (o no la admite) lo decide el servidor.
    let idVariacion: number | null = null
    if (item.idVariacion !== undefined && item.idVariacion !== null) {
      if (!idValido(item.idVariacion)) throw new ErrorPedido(400, 'Hay un producto del pedido con datos inválidos.')
      idVariacion = item.idVariacion
    }
    const extras = validarExtras(item.extras)
    const aclaracion = validarAclaracionItem(item.aclaracion)
    // Una combinación va en una sola línea con su cantidad.
    const combo = validarEleccionesCombo(item.combo)
    const clave = claveCombinacion(item.idProducto, idVariacion, extras, aclaracion, combo)
    if (vistos.has(clave)) throw new ErrorPedido(400, 'Hay un producto repetido en el pedido.')
    vistos.add(clave)
    return {
      idProducto: item.idProducto, cantidad, idVariacion, extras,
      ...(aclaracion ? { aclaracion } : {}), ...(combo.length > 0 ? { combo } : {}),
    }
  })
}

// Opcional; vacía = sin aclaración. Que la categoría la admita lo revisa el servidor.
function validarAclaracionItem(valor: unknown): string {
  if (valor === undefined || valor === null) return ''
  if (typeof valor !== 'string') throw new ErrorPedido(400, MENSAJE_ACLARACION_ITEM)
  const texto = normalizarAclaracionItem(valor)
  if (texto.length > MAX_ACLARACION_ITEM) throw new ErrorPedido(400, MENSAJE_ACLARACION_ITEM)
  return texto
}

// Extras de una línea: opcionales (sin extras = lista vacía), ids sin repetir y hasta
// MAX_EXTRAS_ITEM. Se devuelven ordenados. Que existan y correspondan al producto lo
// revisa el servidor.
function validarExtras(valor: unknown): number[] {
  if (valor === undefined || valor === null) return []
  if (!Array.isArray(valor) || !valor.every(idValido)) {
    throw new ErrorPedido(400, 'Hay un producto del pedido con datos inválidos.')
  }
  if (valor.length > MAX_EXTRAS_ITEM) {
    throw new ErrorPedido(400, `Cada producto puede llevar hasta ${MAX_EXTRAS_ITEM} extras.`)
  }
  if (new Set(valor).size !== valor.length) throw new ErrorPedido(400, 'Hay un extra repetido en un producto del pedido.')
  return [...valor].sort((a, b) => a - b)
}

export function validarPedidoOnline(cuerpo: unknown): PedidoOnlineValidado {
  const datos = objeto(cuerpo, 'Enviá un objeto JSON con los datos del pedido.')
  soloCampos(
    datos,
    ['slugSucursal', 'cliente', 'tipoEntrega', 'direccion', 'idLocalidad', 'ubicacion', 'referencias', 'metodoPago', 'aclaracion', 'items', 'recargoDeliveryAceptado'],
    'El pedido tiene campos que no se reconocen.',
  )

  if (typeof datos.slugSucursal !== 'string' || !datos.slugSucursal) throw new ErrorPedido(400, 'Indicá la sucursal.')
  // Un slug con otra forma no puede existir: se responde igual que una sucursal inexistente.
  if (!/^[a-z0-9-]{1,80}$/.test(datos.slugSucursal)) throw new ErrorPedido(404, MENSAJE_SUCURSAL_NO_DISPONIBLE)

  const cliente = validarCliente(datos.cliente)

  if (datos.tipoEntrega !== 'retiro' && datos.tipoEntrega !== 'delivery') {
    throw new ErrorPedido(400, 'Elegí si retirás en el local o pedís delivery.')
  }
  const tipoEntrega = datos.tipoEntrega

  // En retiro, dirección, localidad e indicaciones se ignoran (no se guardan).
  let direccion: string | null = null
  let idLocalidad: number | null = null
  let ubicacion: string | null = null
  let referencias: string | null = null
  if (tipoEntrega === 'delivery') {
    const texto = typeof datos.direccion === 'string' ? datos.direccion.trim() : ''
    if (texto.length < MIN_DIRECCION || texto.length > MAX_DIRECCION) throw new ErrorPedido(400, MENSAJE_DIRECCION)
    direccion = texto
    // Elegir una localidad es opcional si se escribe una dirección completa.
    if (datos.idLocalidad !== undefined && datos.idLocalidad !== null) {
      if (!idValido(datos.idLocalidad)) throw new ErrorPedido(400, 'Elegí una localidad válida.')
      idLocalidad = datos.idLocalidad
    }
    const limpias = limpiarReferencias(datos.referencias)
    ubicacion = validarUbicacion(datos.ubicacion)
    if (!ubicacion && idLocalidad === null && !separarDireccion(direccion)) throw new ErrorPedido(400, MENSAJE_DIRECCION_COMPLETA)
    if (limpias === undefined) throw new ErrorPedido(400, MENSAJE_REFERENCIAS)
    referencias = limpias
  }

  if (datos.metodoPago !== 'efectivo' && datos.metodoPago !== 'transferencia') {
    throw new ErrorPedido(400, 'Elegí cómo vas a pagar: efectivo o transferencia.')
  }

  return {
    slugSucursal: datos.slugSucursal,
    cliente,
    tipoEntrega,
    direccion,
    idLocalidad,
    ubicacion,
    referencias,
    metodoPago: datos.metodoPago,
    aclaracion: validarAclaracion(datos.aclaracion),
    items: validarItems(datos.items),
    recargoDeliveryAceptado: tipoEntrega === 'delivery' ? validarRecargoAceptado(datos.recargoDeliveryAceptado) : null,
  }
}

// ---- Caja (POST /api/pedidos/caja) ----

export type PedidoCajaValidado = {
  cliente: { nombre: string; telefono: string | null }
  tipoEntrega: TipoEntregaOnline
  metodoPago: MetodoPagoOnline
  // Solo en delivery; en retiro no se aceptan (un dato de más se rechaza, no se ignora).
  direccion: string | null
  idLocalidad: number | null
  ubicacion: string | null
  referencias: string | null
  aclaracion: string | null
  items: ItemPedidoOnline[]
  recargoDeliveryAceptado: number | null
  // Caja donde se cobra y PIN de quien cobra (queda como responsable del cobro). Null solo
  // tiene sentido en modo emprendedor, donde el administrador cobra sin PIN: lo decide
  // identificarPorPin.
  idCaja: number
  pin: string | null
  // Pago dividido: cada parte con su método. Sin esto, se paga todo con `metodoPago`.
  pagos: PagoCaja[] | null
}

export type PagoCaja = { metodo: MetodoPagoOnline; monto: number }

const MAX_MONTO_PAGO = 100_000_000

// Hasta dos pagos, uno por método (efectivo y transferencia), con monto positivo.
function validarPagos(valor: unknown): PagoCaja[] | null {
  if (valor === undefined) return null
  const mensaje = 'Revisá cómo se divide el pago.'
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > 2) throw new ErrorPedido(400, mensaje)
  const pagos = valor.map((pago): PagoCaja => {
    const datos = objeto(pago, mensaje)
    soloCampos(datos, ['metodo', 'monto'], mensaje)
    if (datos.metodo !== 'efectivo' && datos.metodo !== 'transferencia') throw new ErrorPedido(400, mensaje)
    if (typeof datos.monto !== 'number' || !Number.isFinite(datos.monto) || datos.monto <= 0 || datos.monto > MAX_MONTO_PAGO) throw new ErrorPedido(400, mensaje)
    return { metodo: datos.metodo, monto: Math.round(datos.monto * 100) / 100 }
  })
  if (pagos.length === 2 && pagos[0].metodo === pagos[1].metodo) throw new ErrorPedido(400, mensaje)
  return pagos
}

const CAMPOS_DELIVERY = ['direccion', 'idLocalidad', 'ubicacion', 'referencias']

// Retiro: solo el nombre. Delivery: celular, dirección, localidad (según la sucursal) e
// indicaciones opcionales. A diferencia del menú público, un dato que no corresponde al
// tipo de entrega se rechaza: en Caja es un error de la pantalla, no del cliente.
export function validarPedidoCaja(cuerpo: unknown): PedidoCajaValidado {
  const datos = objeto(cuerpo, 'Enviá un objeto JSON con los datos del pedido.')
  soloCampos(
    datos,
    ['cliente', 'tipoEntrega', 'metodoPago', 'aclaracion', 'items', 'recargoDeliveryAceptado', 'idCaja', 'pin', 'pagos', ...CAMPOS_DELIVERY],
    'El pedido tiene campos que no se reconocen.',
  )

  const cliente = objeto(datos.cliente, 'Completá los datos del cliente.')
  soloCampos(cliente, ['nombre', 'telefono'], 'Los datos del cliente tienen campos que no se reconocen.')
  // En Caja no se exige "solo letras": el cajero puede anotar "Mesa 4" o "Juan 2".
  if (typeof cliente.nombre !== 'string' || !cliente.nombre.trim() || cliente.nombre.trim().length > MAX_NOMBRE_CLIENTE) {
    throw new ErrorPedido(400, MENSAJE_NOMBRE_CLIENTE)
  }
  const nombre = cliente.nombre.trim()

  if (datos.tipoEntrega !== 'retiro' && datos.tipoEntrega !== 'delivery') {
    throw new ErrorPedido(400, 'Elegí si el pedido es para retirar o delivery.')
  }
  const tipoEntrega = datos.tipoEntrega

  if (datos.metodoPago !== 'efectivo' && datos.metodoPago !== 'transferencia') {
    throw new ErrorPedido(400, 'Elegí el método de pago: efectivo o transferencia.')
  }
  const metodoPago = datos.metodoPago
  const aclaracion = validarAclaracion(datos.aclaracion)
  const items = validarItems(datos.items)
  if (!idValido(datos.idCaja)) throw new ErrorPedido(400, 'Elegí la caja.')
  const idCaja = datos.idCaja
  const pin = pinOpcional(datos.pin)
  const pagos = validarPagos(datos.pagos)

  if (tipoEntrega === 'retiro') {
    if ('telefono' in cliente || CAMPOS_DELIVERY.some((campo) => campo in datos)) {
      throw new ErrorPedido(400, 'Un pedido para retirar no lleva celular, dirección ni indicaciones.')
    }
    return {
      cliente: { nombre, telefono: null }, tipoEntrega, metodoPago,
      direccion: null, idLocalidad: null, ubicacion: null, referencias: null, aclaracion, items, recargoDeliveryAceptado: null,
      idCaja, pin, pagos,
    }
  }

  const entrega = validarDatosDelivery({ ...datos, telefono: cliente.telefono })
  return {
    cliente: { nombre, telefono: entrega.telefono }, tipoEntrega, metodoPago,
    direccion: entrega.direccion, idLocalidad: entrega.idLocalidad, ubicacion: entrega.ubicacion, referencias: entrega.referencias, aclaracion, items, recargoDeliveryAceptado: entrega.recargoDeliveryAceptado,
    idCaja, pin, pagos,
  }
}

// ---- Acciones del personal (PATCH /api/pedidos/{id}) ----

export const MAX_MOTIVO = 200

export type CambioCantidad = { idDetalle: number; cantidad: number }

function validarCantidades(valor: unknown): CambioCantidad[] {
  const mensaje = 'Revisá las cantidades del pedido.'
  if (!Array.isArray(valor) || valor.length > MAX_ITEMS_PEDIDO) throw new ErrorPedido(400, mensaje)
  const vistos = new Set<number>()
  return valor.map((elemento) => {
    const { idDetalle, cantidad, ...resto } = objeto(elemento, mensaje)
    if (Object.keys(resto).length > 0 || !idValido(idDetalle) || vistos.has(idDetalle)) throw new ErrorPedido(400, mensaje)
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 0 || cantidad > MAX_CANTIDAD_ITEM) {
      throw new ErrorPedido(400, mensaje)
    }
    vistos.add(idDetalle)
    return { idDetalle, cantidad }
  })
}

export type AccionPedido =
  // "Entregado y cobrado" pide PIN y caja cuando hay efectivo por cobrar (lo decide el servidor).
  | { accion: AccionEstado; pin: string | null; idCaja: number | null }
  | { accion: 'cancelar'; motivo: string; pin: string | null }
  // Cantidad final de líneas que ya estaban (0 la quita) y productos que se suman.
  | { accion: 'modificarPedido'; cantidades: CambioCantidad[]; items: ItemPedidoOnline[]; pin: string | null }
  | { accion: 'deshacer'; estadoAnterior: EstadoPedido }
  | { accion: 'cambiarTipoEntrega'; tipoEntrega: 'retiro' }
  | ({ accion: 'cambiarTipoEntrega'; tipoEntrega: 'delivery' } & DatosDeliveryValidados)

export function validarAccionPedido(cuerpo: unknown): AccionPedido {
  const datos = objeto(cuerpo, 'Enviá un objeto JSON con la acción.')
  const { accion } = datos

  if (typeof accion === 'string' && (ACCIONES_ESTADO as readonly string[]).includes(accion)) {
    // Confirmar una transferencia también lleva el PIN de quien la verifica.
    const campos = accion === 'marcarEntregado' ? ['accion', 'pin', 'idCaja'] : accion === 'confirmarPago' ? ['accion', 'pin'] : ['accion']
    soloCampos(datos, campos, 'La acción tiene campos que no se reconocen.')
    if (datos.idCaja !== undefined && !idValido(datos.idCaja)) throw new ErrorPedido(400, 'Elegí la caja.')
    return { accion: accion as AccionEstado, pin: pinOpcional(datos.pin), idCaja: (datos.idCaja as number | undefined) ?? null }
  }

  if (accion === 'cancelar') {
    soloCampos(datos, ['accion', 'motivo', 'pin'], 'La acción tiene campos que no se reconocen.')
    if (typeof datos.motivo !== 'string' || datos.motivo.trim().length < 3 || datos.motivo.trim().length > MAX_MOTIVO) {
      throw new ErrorPedido(400, `Escribí el motivo de la cancelación (hasta ${MAX_MOTIVO} caracteres).`)
    }
    return { accion, motivo: datos.motivo.trim(), pin: pinOpcional(datos.pin) }
  }

  if (accion === 'modificarPedido') {
    soloCampos(datos, ['accion', 'cantidades', 'items', 'pin'], 'La acción tiene campos que no se reconocen.')
    const cantidades = validarCantidades(datos.cantidades)
    const items = Array.isArray(datos.items) && datos.items.length === 0 ? [] : validarItems(datos.items)
    if (cantidades.length === 0 && items.length === 0) throw new ErrorPedido(400, 'No hay cambios para guardar.')
    return { accion, cantidades, items, pin: pinOpcional(datos.pin) }
  }

  if (accion === 'deshacer') {
    soloCampos(datos, ['accion', 'estadoAnterior'], 'La acción tiene campos que no se reconocen.')
    if (typeof datos.estadoAnterior !== 'string' || !(ESTADOS_PEDIDO as readonly string[]).includes(datos.estadoAnterior)) {
      throw new ErrorPedido(400, 'Indicá el estado al que vuelve el pedido.')
    }
    return { accion, estadoAnterior: datos.estadoAnterior as EstadoPedido }
  }

  if (accion === 'cambiarTipoEntrega') {
    if (datos.tipoEntrega === 'retiro') {
      // Pasar a retiro borra dirección, localidad e indicaciones: no se manda nada más.
      soloCampos(datos, ['accion', 'tipoEntrega'], 'Un pedido para retirar no lleva dirección ni indicaciones.')
      return { accion, tipoEntrega: 'retiro' }
    }
    if (datos.tipoEntrega === 'delivery') {
      soloCampos(
        datos,
        ['accion', 'tipoEntrega', 'telefono', 'recargoDeliveryAceptado', ...CAMPOS_DELIVERY],
        'La acción tiene campos que no se reconocen.',
      )
      return { accion, tipoEntrega: 'delivery', ...validarDatosDelivery(datos) }
    }
    throw new ErrorPedido(400, 'Elegí si el pedido es para retirar o delivery.')
  }

  throw new ErrorPedido(400, 'La acción no es válida.')
}

function validarRecargoAceptado(valor: unknown): number {
  if (!recargoDeliveryValido(valor)) throw new ErrorPedido(400, 'Calculá el envío y revisá el total antes de confirmar.')
  return valor
}

export function validarCotizacionDelivery(cuerpo: unknown, publica: boolean) {
  const datos = objeto(cuerpo, 'Enviá los datos de la dirección de entrega.')
  soloCampos(datos, ['direccion', 'idLocalidad', 'ubicacion', ...(publica ? ['slugSucursal'] : [])], 'La cotización tiene campos que no se reconocen.')
  if (publica && (typeof datos.slugSucursal !== 'string' || !/^[a-z0-9-]{1,80}$/.test(datos.slugSucursal))) throw new ErrorPedido(400, 'Indicá una sucursal válida.')
  if (typeof datos.direccion !== 'string' || datos.direccion.trim().length < MIN_DIRECCION || datos.direccion.trim().length > MAX_DIRECCION) throw new ErrorPedido(400, MENSAJE_DIRECCION)
  const idLocalidad = datos.idLocalidad ?? null
  if (idLocalidad !== null && !idValido(idLocalidad)) throw new ErrorPedido(400, 'Elegí una localidad válida.')
  const ubicacion = validarUbicacion(datos.ubicacion)
  if (!ubicacion && idLocalidad === null && !separarDireccion(datos.direccion.trim())) throw new ErrorPedido(400, MENSAJE_DIRECCION_COMPLETA)
  return { direccion: datos.direccion.trim(), idLocalidad: idLocalidad as number | null, ubicacion, slugSucursal: datos.slugSucursal as string }
}

// Lo que se va escribiendo en el campo de dirección, para pedir sugerencias.
export function validarBusquedaDireccion(cuerpo: unknown, publica: boolean) {
  const datos = objeto(cuerpo, 'Enviá el texto de la dirección.')
  soloCampos(datos, ['texto', 'localidad', ...(publica ? ['slugSucursal'] : [])], 'La búsqueda tiene campos que no se reconocen.')
  if (publica && (typeof datos.slugSucursal !== 'string' || !/^[a-z0-9-]{1,80}$/.test(datos.slugSucursal))) throw new ErrorPedido(400, 'Indicá una sucursal válida.')
  if (typeof datos.texto !== 'string' || datos.texto.trim().length > MAX_DIRECCION) throw new ErrorPedido(400, MENSAJE_DIRECCION)
  // Localidad de delivery elegida: las sugerencias se buscan solo ahí.
  let localidad: { nombre: string; provincia: string } | null = null
  if (datos.localidad !== undefined && datos.localidad !== null) {
    const l = objeto(datos.localidad, 'Elegí una localidad válida.')
    soloCampos(l, ['nombre', 'provincia'], 'Elegí una localidad válida.')
    if (typeof l.nombre !== 'string' || !l.nombre.trim() || l.nombre.length > 100
      || typeof l.provincia !== 'string' || !l.provincia.trim() || l.provincia.length > 100) throw new ErrorPedido(400, 'Elegí una localidad válida.')
    localidad = { nombre: l.nombre.trim(), provincia: l.provincia.trim() }
  }
  return { texto: datos.texto.trim(), localidad, slugSucursal: datos.slugSucursal as string }
}

// Pedido de las localidades de delivery de la sucursal (menú público).
export function validarConsultaZonas(cuerpo: unknown) {
  const datos = objeto(cuerpo, 'Indicá la sucursal.')
  soloCampos(datos, ['slugSucursal'], 'La consulta tiene campos que no se reconocen.')
  if (typeof datos.slugSucursal !== 'string' || !/^[a-z0-9-]{1,80}$/.test(datos.slugSucursal)) throw new ErrorPedido(400, 'Indicá una sucursal válida.')
  return { slugSucursal: datos.slugSucursal }
}
