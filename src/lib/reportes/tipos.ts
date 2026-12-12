// Contrato entre la pantalla de Reportes y el backend (GET /api/reportes).
//
// - Las ventas cuentan solo pedidos con estadoPago 'pagado', independientemente de la entrega.
// - El detalle incluye todos los pedidos del rango, también los pendientes de pago.
// - El rango se filtra por Pedido.fecha (cuando se hizo el pedido).
// - Fechas y horas en hora de Argentina.

import type { EstadoPedido, EstadoPago, MetodoPago, OrigenPedido, TipoEntrega } from '@/lib/pedidos/pedidos-estados'

export type Agrupacion = 'dia' | 'semana' | 'mes'

// Query: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&sucursal=<id|todas>&agrupacion=dia|semana|mes
// Un supervisor solo puede pedir su sucursal; "todas" es solo para el admin.
export type FiltrosReportes = {
  desde: string // inclusive
  hasta: string // inclusive
  sucursal: number | 'todas'
  agrupacion: Agrupacion
}

type Totales = { totalVendido: number; cantidadPedidos: number }

export type ResumenVentas = Totales & { ticketPromedio: number }

// periodo: día 'AAAA-MM-DD', semana = su lunes 'AAAA-MM-DD', mes 'AAAA-MM'.
// Incluye los períodos sin ventas (en 0), ordenados.
export type VentaPorPeriodo = Totales & { periodo: string }

// Siempre 24 filas (hora 0 a 23).
export type VentaPorHora = Totales & { hora: number }

// Top 10 por cantidad.
export type ProductoMasVendido = { idProducto: number; nombre: string; cantidad: number; totalVendido: number }

// Unidades que salieron dentro de cada combo, por producto y tamaño.
export type ComponenteVendido = { combo: string; producto: string; unidades: number }

export type VentaPorSucursal =Totales & { idSucursal: number; nombre: string }
export type VentaPorMetodoPago = Totales & { metodoPago: MetodoPago }
export type VentaPorOrigen = Totales & { origen: OrigenPedido }
export type VentaPorEntrega = Totales & { tipoEntrega: TipoEntrega }

// Promedio de pedidos por día de la semana (0 = domingo) y hora, en el rango elegido.
// Solo las combinaciones con pedidos.
export type DemandaEsperada = { diaSemana: number; hora: number; promedioPedidos: number }

// Alguien del personal. El id distingue a dos personas con el mismo nombre.
export type Persona = { idUsuario: number; nombre: string }

// Cancelación o modificación de un pedido: quién la hizo y, si canceló, por qué.
export type CambioPedido = { tipo: 'cancelacion' | 'modificacion'; persona: Persona | null; motivo: string | null }

// Una fila por pedido registrado, del más nuevo al más viejo; vendido depende solo del pago.
export type PedidoReporte = {
  idPedido: number
  fecha: string // 'AAAA-MM-DDTHH:mm'
  sucursal: string
  cliente: string // nombre y apellido
  cobradoPor: Persona[] // quienes cobraron, sin repetir; vacío si no hay cobro con usuario
  cambios: CambioPedido[] // del más viejo al más nuevo
  origen: OrigenPedido
  tipoEntrega: TipoEntrega
  estadoPedido: EstadoPedido
  metodoPago: MetodoPago
  estadoPago: EstadoPago
  vendido: boolean
  productos: string[] // nombres sin repetir, incluidos también en pedidos pendientes
  cantidadProductos: number // suma de las cantidades de sus detalles
  recargoDelivery: number
  subtotal: number
  total: number
}

// Un turno de caja (de la apertura al cierre) con lo cobrado. Los cancelados no cuentan.
export type TurnoReporte = {
  idTurno: number
  caja: string
  sucursal: string
  abrio: string
  cerro: string | null // null = todavía abierto
  cerroOtraPersona: boolean | null // null = todavía abierto
  apertura: string // 'AAAA-MM-DDTHH:mm'
  cierre: string | null
  montoInicial: number
  efectivoCobrado: number
  transferenciaCobrada: number
  efectivoRetirado?: number
  retiros?: { monto: number; motivo: string; fecha: string; responsable: string }[]
  // Arqueo (solo en turnos cerrados): lo que el sistema esperaba, lo contado y la diferencia.
  efectivoEsperado: number | null
  efectivoContado: number | null
  diferencia: number | null
}

export type RetiroReporte = {
  idRetiro: number
  idTurno: number
  idCaja: number
  idUsuario: number
  fecha: string
  caja: string
  sucursal: string
  responsable: string
  monto: number
  motivo: string
}

export type DatosReportes = {
  resumen: ResumenVentas
  ventasPorPeriodo: VentaPorPeriodo[]
  ventasPorHora: VentaPorHora[]
  productosMasVendidos: ProductoMasVendido[]
  componentesVendidos: ComponenteVendido[] // por combo, y dentro de cada uno de más a menos
  ventasPorSucursal: VentaPorSucursal[] | null // null si se filtró una sucursal
  ventasPorMetodoPago: VentaPorMetodoPago[]
  ventasPorOrigen: VentaPorOrigen[]
  ventasPorEntrega: VentaPorEntrega[]
  demanda: DemandaEsperada[]
  pedidos: PedidoReporte[]
  turnos: TurnoReporte[]
  retiros?: RetiroReporte[]
}
