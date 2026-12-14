// Cada tabla de Reportes: título y columnas. La pantalla, el PDF y el Excel leen de acá,
// así las columnas no se repiten en tres lugares. En qué pestaña va cada una: secciones.ts.
// Sin React ni imports de servidor.

import type { EstadoPedido, EstadoPago, MetodoPago, OrigenPedido, TipoEntrega } from '@/lib/pedidos/pedidos-estados'
import { formatearPrecio } from '@/lib/utils/precio'
import { textoCambios, textoCobradoPor } from './participacion'
import type { Agrupacion, DatosReportes } from './tipos'

export type IdPestana = 'periodo' | 'horario' | 'productos' | 'combos' |'sucursales' | 'pago' | 'origen' | 'entrega' | 'demanda' | 'pedidos' | 'turnos' | 'retiros'
export type Formato = 'texto' | 'numero' | 'precio'
export type Valor = string | number
export type Columna = { titulo: string; formato: Formato; multilinea?: boolean }

export type Pestana = {
  id: IdPestana
  titulo: string
  columnas: Columna[]
  // Valores crudos: la pantalla y el PDF los formatean; el Excel los guarda como números.
  filas: (datos: DatosReportes, agrupacion: Agrupacion) => Valor[][]
  // Si falta, la pestaña se muestra siempre.
  disponible?: (datos: DatosReportes) => boolean
}

export const NOMBRES_METODO_PAGO: Record<MetodoPago, string> = { efectivo: 'Efectivo', transferencia: 'Transferencia' }
const NOMBRES_ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  pendiente_pago: 'Pendiente de pago', recibido: 'Recibido', en_preparacion: 'En preparación',
  listo: 'Listo', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado',
}
const NOMBRES_ESTADO_PAGO: Record<EstadoPago, string> = {
  pagado: 'Pagado', pendiente: 'Pendiente', pendiente_verificacion: 'Pendiente de verificación',
}
// "Canal": por dónde entró el pedido (en el local o por el menú online). Se evita
// "Mostrador" porque se confunde con la entrega (retirar en el mostrador).
export const NOMBRES_ORIGEN: Record<OrigenPedido, string> = { mostrador: 'Presencial', online: 'Online' }
const NOMBRES_ENTREGA: Record<TipoEntrega, string> = { retiro: 'Retiro', delivery: 'Delivery' }
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

const formatoNumero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })
const formatoDia = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const formatoDiaMes = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })
const formatoMes = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function formatear(valor: Valor, formato: Formato) {
  if (formato === 'texto' || typeof valor === 'string') return String(valor)
  return formato === 'precio' ? formatearPrecio(valor) : formatoNumero.format(valor)
}

function nombrePeriodo(periodo: string, agrupacion: Agrupacion) {
  if (agrupacion === 'mes') return formatoMes.format(new Date(periodo + '-01T00:00:00Z'))
  const fecha = new Date(periodo + 'T00:00:00Z')
  return agrupacion === 'semana' ? `Semana del ${formatoDiaMes.format(fecha)}` : formatoDia.format(fecha)
}

// 'AAAA-MM-DDTHH:mm' → 'DD/MM/AAAA HH:mm'
function fechaYHora(fecha: string) {
  const [dia, hora] = fecha.split('T')
  return `${dia.split('-').reverse().join('/')} ${hora}`
}

const nombreHora = (hora: number) => `${String(hora).padStart(2, '0')}:00`

const PEDIDOS: Columna = { titulo: 'Pedidos', formato: 'numero' }
const TOTAL: Columna = { titulo: 'Total vendido', formato: 'precio' }

export const PESTANAS: Pestana[] = [
  {
    id: 'periodo',
    titulo: 'Ventas por período',
    columnas: [{ titulo: 'Período', formato: 'texto' }, PEDIDOS, TOTAL],
    filas: (datos, agrupacion) =>
      datos.ventasPorPeriodo.map((f) => [nombrePeriodo(f.periodo, agrupacion), f.cantidadPedidos, f.totalVendido]),
  },
  {
    id: 'horario',
    titulo: 'Ventas por horario',
    columnas: [{ titulo: 'Hora', formato: 'texto' }, PEDIDOS, TOTAL],
    filas: (datos) => datos.ventasPorHora.map((f) => [nombreHora(f.hora), f.cantidadPedidos, f.totalVendido]),
  },
  {
    id: 'productos',
    titulo: 'Productos más vendidos',
    columnas: [{ titulo: 'Producto', formato: 'texto' }, { titulo: 'Cantidad', formato: 'numero' }, TOTAL],
    filas: (datos) => datos.productosMasVendidos.map((f) => [f.nombre, f.cantidad, f.totalVendido]),
  },
  {
    // Los sabores y bebidas que salieron dentro de combos y docenas. No llevan precio propio.
    id: 'combos',
    titulo: 'Dentro de los combos',
    columnas: [{ titulo: 'Combo', formato: 'texto' }, { titulo: 'Llevó', formato: 'texto' }, { titulo: 'Unidades', formato: 'numero' }],
    filas: (datos) => datos.componentesVendidos.map((f) => [f.combo, f.producto, f.unidades]),
  },
  {
    id: 'sucursales',
    titulo: 'Ventas por sucursal',
    columnas: [{ titulo: 'Sucursal', formato: 'texto' }, PEDIDOS, TOTAL],
    filas: (datos) => (datos.ventasPorSucursal ?? []).map((f) => [f.nombre, f.cantidadPedidos, f.totalVendido]),
    disponible: (datos) => datos.ventasPorSucursal !== null,
  },
  {
    id: 'pago',
    titulo: 'Métodos de pago',
    // Un pedido pagado en dos partes cuenta dos pagos.
    columnas: [{ titulo: 'Método', formato: 'texto' }, { titulo: 'Pagos', formato: 'numero' }, TOTAL],
    filas: (datos) =>
      datos.ventasPorMetodoPago.map((f) => [NOMBRES_METODO_PAGO[f.metodoPago], f.cantidadPedidos, f.totalVendido]),
  },
  {
    id: 'origen',
    titulo: 'Canales de venta',
    columnas: [{ titulo: 'Canal', formato: 'texto' }, PEDIDOS, TOTAL],
    filas: (datos) => datos.ventasPorOrigen.map((f) => [NOMBRES_ORIGEN[f.origen], f.cantidadPedidos, f.totalVendido]),
  },
  {
    id: 'entrega',
    titulo: 'Tipos de entrega',
    columnas: [{ titulo: 'Entrega', formato: 'texto' }, PEDIDOS, TOTAL],
    filas: (datos) => datos.ventasPorEntrega.map((f) => [NOMBRES_ENTREGA[f.tipoEntrega], f.cantidadPedidos, f.totalVendido]),
  },
  {
    id: 'demanda',
    titulo: 'Demanda esperada',
    columnas: [{ titulo: 'Día', formato: 'texto' }, { titulo: 'Hora', formato: 'texto' }, { titulo: 'Pedidos promedio', formato: 'numero' }],
    filas: (datos) => datos.demanda.map((f) => [DIAS_SEMANA[f.diaSemana], nombreHora(f.hora), f.promedioPedidos]),
  },
  {
    id: 'pedidos',
    titulo: 'Detalle de pedidos',
    columnas: [
      { titulo: 'N.º', formato: 'texto' },
      { titulo: 'Fecha', formato: 'texto', multilinea: true },
      { titulo: 'Sucursal', formato: 'texto' },
      { titulo: 'Cliente', formato: 'texto', multilinea: true },
      { titulo: 'Cobrado por', formato: 'texto', multilinea: true },
      { titulo: 'Cancelado o modificado', formato: 'texto', multilinea: true },
      { titulo: 'Canal', formato: 'texto' },
      { titulo: 'Entrega', formato: 'texto' },
      { titulo: 'Estado del pedido', formato: 'texto', multilinea: true },
      { titulo: 'Pago', formato: 'texto' },
      { titulo: 'Estado de pago', formato: 'texto', multilinea: true },
      { titulo: 'Vendido', formato: 'texto' },
      { titulo: 'Productos', formato: 'texto', multilinea: true },
      { titulo: 'Cantidad', formato: 'numero' },
      { titulo: 'Subtotal', formato: 'precio' },
      { titulo: 'Recargo delivery', formato: 'precio', multilinea: true },
      { titulo: 'Total', formato: 'precio' },
    ],
    filas: (datos) =>
      datos.pedidos.map((p) => [
        p.idPedido, fechaYHora(p.fecha), p.sucursal, p.cliente,
        textoCobradoPor(p), textoCambios(p),
        NOMBRES_ORIGEN[p.origen], NOMBRES_ENTREGA[p.tipoEntrega], NOMBRES_ESTADO_PEDIDO[p.estadoPedido], NOMBRES_METODO_PAGO[p.metodoPago],
        NOMBRES_ESTADO_PAGO[p.estadoPago], p.vendido ? 'Sí' : 'No', (p.productos ?? []).join(', '), p.cantidadProductos, p.subtotal, p.recargoDelivery, p.total,
      ]),
  },
  {
    // Arqueo de cada turno de caja: lo cobrado y la diferencia entre lo esperado y lo contado.
    id: 'turnos',
    titulo: 'Aperturas y cierres',
    columnas: [
      { titulo: 'Caja', formato: 'texto' },
      { titulo: 'Sucursal', formato: 'texto' },
      { titulo: 'Abrió', formato: 'texto', multilinea: true },
      { titulo: 'Cerró', formato: 'texto', multilinea: true },
      { titulo: '¿Cerró quien abrió?', formato: 'texto', multilinea: true },
      { titulo: 'Apertura', formato: 'texto', multilinea: true },
      { titulo: 'Cierre', formato: 'texto', multilinea: true },
      { titulo: 'Efectivo inicial', formato: 'precio', multilinea: true },
      { titulo: 'Efectivo cobrado', formato: 'precio', multilinea: true },
      { titulo: 'Transferencias', formato: 'precio' },
      { titulo: 'Retiros de efectivo', formato: 'precio', multilinea: true },
      { titulo: 'Esperado', formato: 'precio' },
      { titulo: 'Contado', formato: 'precio' },
      { titulo: 'Diferencia', formato: 'precio' },
    ],
    filas: (datos) =>
      datos.turnos.map((t) => [
        t.caja, t.sucursal, t.abrio, t.cerro ?? 'Abierta',
        t.cerroOtraPersona === null ? '-' : t.cerroOtraPersona ? 'No, otra persona' : 'Sí', fechaYHora(t.apertura), t.cierre ? fechaYHora(t.cierre) : '-',
        t.montoInicial, t.efectivoCobrado, t.transferenciaCobrada,
        t.efectivoRetirado ?? 0,
        t.efectivoEsperado ?? '-', t.efectivoContado ?? '-', t.diferencia ?? '-',
      ]),
  },
  {
    id: 'retiros', titulo: 'Retiros de caja',
    columnas: [
      { titulo: 'Fecha', formato: 'texto', multilinea: true },
      { titulo: 'Caja', formato: 'texto' },
      { titulo: 'Sucursal', formato: 'texto' },
      { titulo: 'Responsable', formato: 'texto', multilinea: true },
      { titulo: 'Motivo', formato: 'texto', multilinea: true },
      { titulo: 'Monto', formato: 'precio' },
    ],
    filas: datos => (datos.retiros ?? []).map(r => [fechaYHora(r.fecha), r.caja, r.sucursal, r.responsable, r.motivo, r.monto]),
  },
]

// Cada pestaña mira sus propios datos: una caja abierta se ve aunque todavía no haya ventas.
export function estaVacia(id: IdPestana, datos: DatosReportes) {
  if (id === 'pedidos') return datos.pedidos.length === 0
  if (id === 'turnos') return datos.turnos.length === 0
  if (id === 'retiros') return !datos.retiros?.length
  if (id === 'combos') return datos.componentesVendidos.length === 0
  return datos.resumen.cantidadPedidos === 0
}
