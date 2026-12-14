import type { Prisma, PrismaClient } from '@prisma/client'
import { nombreOpcion } from '@/lib/combos/combos-reglas'
import { ESTADOS_PEDIDO } from '@/lib/pedidos/pedidos-estados'
import { prisma } from '@/lib/db/prisma'
import type { Agrupacion, CambioPedido, ComponenteVendido,DatosReportes, FiltrosReportes, PedidoReporte, Persona, ProductoMasVendido, TurnoReporte, VentaPorPeriodo } from './tipos'

export class ErrorReporte extends Error {
  constructor(public status: number, mensaje: string) {
    super(mensaje)
  }
}

const DIA = 86_400_000
const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function fechaArgentina(fecha: Date) {
  const partes = Object.fromEntries(formato.formatToParts(fecha).map(({ type, value }) => [type, value]))
  return `${partes.year}-${partes.month}-${partes.day}T${partes.hour}:${partes.minute}:${partes.second}`
}

function diaValido(valor: string | null): valor is string {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor < '1900-01-01' || valor > '9998-12-31') return false
  const fecha = new Date(valor + 'T00:00:00Z')
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor
}

export function leerFiltros(parametros: URLSearchParams): FiltrosReportes {
  const desde = parametros.get('desde')
  const hasta = parametros.get('hasta')
  const sucursal = parametros.get('sucursal')
  const agrupacion = parametros.get('agrupacion')
  if (!diaValido(desde) || !diaValido(hasta)) {
    throw new ErrorReporte(400, 'Ingresá fechas válidas con formato AAAA-MM-DD.')
  }
  if (desde > hasta) throw new ErrorReporte(400, 'La fecha desde no puede ser posterior a hasta.')
  if (agrupacion !== 'dia' && agrupacion !== 'semana' && agrupacion !== 'mes') {
    throw new ErrorReporte(400, 'La agrupación debe ser día, semana o mes.')
  }
  if (sucursal !== 'todas' && (!sucursal || !/^[1-9]\d*$/.test(sucursal) || !Number.isSafeInteger(Number(sucursal)))) {
    throw new ErrorReporte(400, 'Seleccioná una sucursal válida.')
  }
  return { desde, hasta, agrupacion, sucursal: sucursal === 'todas' ? 'todas' : Number(sucursal) }
}

export function validarPermisos(rol: string, idSucursal: number | null, filtros: FiltrosReportes) {
  if (rol !== 'admin' && rol !== 'supervisor') {
    throw new ErrorReporte(403, 'No tenés permiso para consultar reportes.')
  }
  if (rol === 'supervisor' && (idSucursal === null || filtros.sucursal !== idSucursal)) {
    throw new ErrorReporte(403, 'Solo podés consultar reportes de tu sucursal.')
  }
}

// Convierte medianoche local a un instante UTC usando la zona, no la del servidor.
function inicioLocal(dia: string) {
  const objetivo = new Date(dia + 'T00:00:00Z').getTime()
  let instante = objetivo
  for (let i = 0; i < 4; i++) {
    const local = new Date(fechaArgentina(new Date(instante)) + 'Z').getTime()
    if (local === objetivo) break
    instante += objetivo - local
  }
  return new Date(instante)
}

export function limitesDelRango(filtros: FiltrosReportes) {
  const siguiente = new Date(new Date(filtros.hasta + 'T00:00:00Z').getTime() + DIA).toISOString().slice(0, 10)
  // Fin exclusivo: incluye todos los milisegundos del último día.
  return { gte: inicioLocal(filtros.desde), lt: inicioLocal(siguiente) }
}

function periodoDe(dia: string, agrupacion: Agrupacion) {
  if (agrupacion === 'mes') return dia.slice(0, 7)
  if (agrupacion === 'dia') return dia
  const fecha = new Date(dia + 'T00:00:00Z')
  return new Date(fecha.getTime() - ((fecha.getUTCDay() + 6) % 7) * DIA).toISOString().slice(0, 10)
}

const camposPedido = {
  idPedido: true, fecha: true, idSucursal: true, origenPedido: true,
  metodoPago: true, estadoPago: true, estadoPedido: true, subtotal: true, recargoDelivery: true, total: true,
  pagos: { select: { metodo: true, monto: true, usuario: { select: { idUsuario: true, nombre: true, apellido: true } } }, orderBy: { idPago: 'asc' } },
  eventos: { select: { tipo: true, motivo: true, usuario: { select: { idUsuario: true, nombre: true, apellido: true } } }, orderBy: { idEvento: 'asc' } },
  cliente: { select: { nombre: true, apellido: true } },
  sucursal: { select: { nombre: true } },
  tipoEntrega: { select: { nombre: true } },
  detalles: { select: {
    idProducto: true, cantidad: true, subtotal: true,
    producto: { select: { nombre: true } },
    componentes: { select: {
      idProducto: true, idVariacion: true, cantidad: true,
      producto: { select: { nombre: true } }, variacion: { select: { nombre: true } },
    } },
  } },
} satisfies Prisma.PedidoSelect

type PedidoConsultado = Prisma.PedidoGetPayload<{ select: typeof camposPedido }>
type SucursalConsultada = { idSucursal: number; nombre: string }
const dinero = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100

type UsuarioConsultado = { idUsuario: number; nombre: string; apellido: string }
const persona = (usuario: UsuarioConsultado): Persona =>
  ({ idUsuario: usuario.idUsuario, nombre: [usuario.nombre, usuario.apellido].filter(Boolean).join(' ') })

// Quienes cobraron el pedido, sin repetir (un pago dividido lo cobra una sola persona).
function cobradores(pagos: PedidoConsultado['pagos']) {
  return [...new Map(pagos.flatMap((pago) => (pago.usuario ? [[pago.usuario.idUsuario, persona(pago.usuario)] as const] : []))).values()]
}

function cambiosDe(eventos: PedidoConsultado['eventos']): CambioPedido[] {
  return eventos.flatMap((evento) => (evento.tipo === 'cancelacion' || evento.tipo === 'modificacion'
    ? [{ tipo: evento.tipo, persona: evento.usuario ? persona(evento.usuario) : null, motivo: evento.motivo }]
    : []))
}

export function calcularReportes(
  filtros: FiltrosReportes, pedidos: PedidoConsultado[], sucursales: SucursalConsultada[], turnos: TurnoReporte[] = [],
): DatosReportes {
  const periodos = new Map<string, VentaPorPeriodo>()
  const vecesPorDia = Array<number>(7).fill(0)
  const fin = new Date(filtros.hasta + 'T00:00:00Z').getTime()
  for (let actual = new Date(filtros.desde + 'T00:00:00Z').getTime(); actual <= fin; actual += DIA) {
    const fecha = new Date(actual)
    const periodo = periodoDe(fecha.toISOString().slice(0, 10), filtros.agrupacion)
    if (!periodos.has(periodo)) periodos.set(periodo, { periodo, totalVendido: 0, cantidadPedidos: 0 })
    vecesPorDia[fecha.getUTCDay()]++
  }
  const ventasPorHora = Array.from({ length: 24 }, (_, hora) => ({ hora, totalVendido: 0, cantidadPedidos: 0 }))
  const porSucursal = new Map(sucursales.map((s) => [s.idSucursal, { ...s, totalVendido: 0, cantidadPedidos: 0 }]))
  const ventasPorMetodoPago = (['efectivo', 'transferencia'] as const).map((metodoPago) => ({ metodoPago, totalVendido: 0, cantidadPedidos: 0 }))
  const ventasPorOrigen = (['mostrador', 'online'] as const).map((origen) => ({ origen, totalVendido: 0, cantidadPedidos: 0 }))
  const ventasPorEntrega = (['retiro', 'delivery'] as const).map((tipoEntrega) => ({ tipoEntrega, totalVendido: 0, cantidadPedidos: 0 }))
  const productos = new Map<number, ProductoMasVendido>()
  const componentes = new Map<string, ComponenteVendido>()
  const franjas = new Map<string,{ diaSemana: number; hora: number; cantidad: number }>()
  const filas: PedidoReporte[] = []
  let totalVendido = 0
  let cantidadPedidosPagados = 0

  for (const pedido of [...pedidos].sort((a, b) => b.fecha.getTime() - a.fecha.getTime() || b.idPedido - a.idPedido)) {
    const fecha = fechaArgentina(pedido.fecha).slice(0, 16)
    const dia = fecha.slice(0, 10)
    const hora = Number(fecha.slice(11, 13))
    const origen = pedido.origenPedido
    const metodoPago = pedido.metodoPago
    const estadoPago = pedido.estadoPago
    const estadoPedido = ESTADOS_PEDIDO.find(estado => estado === pedido.estadoPedido)
    const tipoEntrega = pedido.tipoEntrega.nombre
    if ((origen !== 'mostrador' && origen !== 'online') ||
        (metodoPago !== 'efectivo' && metodoPago !== 'transferencia') ||
        (estadoPago !== 'pagado' && estadoPago !== 'pendiente' && estadoPago !== 'pendiente_verificacion') ||
        (tipoEntrega !== 'retiro' && tipoEntrega !== 'delivery') || !estadoPedido) {
      throw new ErrorReporte(500, 'Hay pedidos con datos incompatibles con el reporte. Contactá al administrador.')
    }
    const vendido = estadoPago === 'pagado' && estadoPedido !== 'cancelado'
    filas.push({
      idPedido: pedido.idPedido, fecha, sucursal: pedido.sucursal.nombre,
      cliente: [pedido.cliente.nombre, pedido.cliente.apellido].filter(Boolean).join(' '),
      cobradoPor: cobradores(pedido.pagos),
      cambios: cambiosDe(pedido.eventos),
      origen, metodoPago, estadoPago, estadoPedido, vendido, tipoEntrega,
      productos: [...new Set(pedido.detalles.map((detalle) => detalle.producto.nombre))],
      cantidadProductos: pedido.detalles.reduce((suma, d) => suma + d.cantidad, 0),
      recargoDelivery: dinero(pedido.recargoDelivery),
      subtotal: dinero(pedido.subtotal), total: dinero(pedido.total),
    })
    // Los pendientes se muestran en el detalle, pero no suman ventas ni productos vendidos.
    if (!vendido) continue
    const periodo = periodos.get(periodoDe(dia, filtros.agrupacion))
    if (!periodo) throw new Error('Pedido fuera del rango de reportes')
    for (const fila of [
      periodo, ventasPorHora[hora], porSucursal.get(pedido.idSucursal),
      ventasPorOrigen.find((f) => f.origen === origen),
      ventasPorEntrega.find((f) => f.tipoEntrega === tipoEntrega),
    ]) {
      if (fila) { fila.totalVendido += pedido.total; fila.cantidadPedidos++ }
    }
    // Sin pagos cargados (datos viejos), se toma todo el total con el método del pedido.
    for (const pago of pedido.pagos?.length ? pedido.pagos : [{ metodo: metodoPago, monto: pedido.total }]) {
      const fila = ventasPorMetodoPago.find((f) => f.metodoPago === pago.metodo)
      if (fila) { fila.totalVendido += pago.monto; fila.cantidadPedidos++ }
    }
    totalVendido += pedido.total
    cantidadPedidosPagados++
    for (const detalle of pedido.detalles) {
      const fila = productos.get(detalle.idProducto) ?? {
        idProducto: detalle.idProducto, nombre: detalle.producto.nombre, cantidad: 0, totalVendido: 0,
      }
      fila.cantidad += detalle.cantidad
      fila.totalVendido += detalle.subtotal
      productos.set(detalle.idProducto, fila)
      // La cantidad del componente es por combo: se multiplica por los combos vendidos.
      for (const parte of detalle.componentes) {
        const clave = `${detalle.idProducto}-${parte.idProducto}-${parte.idVariacion ?? 0}`
        const vendida = componentes.get(clave) ?? {
          combo: detalle.producto.nombre, producto: nombreOpcion(parte.producto.nombre, parte.variacion?.nombre ?? null), unidades: 0,
        }
        vendida.unidades += parte.cantidad * detalle.cantidad
        componentes.set(clave, vendida)
      }
    }
    const diaSemana = new Date(dia + 'T00:00:00Z').getUTCDay()
    const clave = `${diaSemana}-${hora}`
    const franja = franjas.get(clave) ?? { diaSemana, hora, cantidad: 0 }
    franja.cantidad++
    franjas.set(clave, franja)
  }
  const redondear = <T extends { totalVendido: number }>(filas: T[]) =>
    filas.map((fila) => ({ ...fila, totalVendido: dinero(fila.totalVendido) }))
  return {
    resumen: {
      totalVendido: dinero(totalVendido), cantidadPedidos: cantidadPedidosPagados,
      ticketPromedio: cantidadPedidosPagados ? Math.round(totalVendido / cantidadPedidosPagados) : 0,
    },
    ventasPorPeriodo: redondear([...periodos.values()]),
    ventasPorHora: redondear(ventasPorHora),
    productosMasVendidos: redondear([...productos.values()].sort((a, b) => b.cantidad - a.cantidad || a.idProducto - b.idProducto).slice(0, 10)),
    componentesVendidos: [...componentes.values()].sort((a, b) =>
      a.combo.localeCompare(b.combo, 'es') || b.unidades - a.unidades || a.producto.localeCompare(b.producto, 'es')),
    ventasPorSucursal: filtros.sucursal === 'todas' ? redondear([...porSucursal.values()]) : null,
    ventasPorMetodoPago: redondear(ventasPorMetodoPago),
    ventasPorOrigen: redondear(ventasPorOrigen),
    ventasPorEntrega: redondear(ventasPorEntrega),
    demanda: [...franjas.values()].map(({ diaSemana, hora, cantidad }) => ({
      diaSemana, hora, promedioPedidos: Math.round(cantidad / vecesPorDia[diaSemana] * 10) / 10,
    })).sort((a, b) => a.diaSemana - b.diaSemana || a.hora - b.hora),
    pedidos: filas,
    turnos,
  }
}

export async function consultarReportes(filtros: FiltrosReportes): Promise<DatosReportes> {
  const sucursales = await prisma.sucursal.findMany({
    where: filtros.sucursal === 'todas' ? {} : { idSucursal: filtros.sucursal },
    select: { idSucursal: true, nombre: true },
    orderBy: { idSucursal: 'asc' },
  })
  if (filtros.sucursal !== 'todas' && !sucursales.length) {
    throw new ErrorReporte(404, 'La sucursal seleccionada no existe.')
  }
  const pedidos = await prisma.pedido.findMany({
    where: {
      fecha: limitesDelRango(filtros),
      ...(filtros.sucursal === 'todas' ? {} : { idSucursal: filtros.sucursal }),
    },
    select: camposPedido,
    orderBy: [{ fecha: 'desc' }, { idPedido: 'desc' }],
  })
  return { ...calcularReportes(filtros, pedidos, sucursales, await consultarTurnos(filtros)), retiros: await consultarRetirosReporte(filtros) }
}

// Los retiros se buscan por su fecha, aunque la caja se haya abierto otro día.
export async function consultarRetirosReporte(filtros: FiltrosReportes, db: Pick<PrismaClient, 'retiroCaja'> = prisma) {
  const retiros = await db.retiroCaja.findMany({
    where: { fecha: limitesDelRango(filtros), ...(filtros.sucursal === 'todas' ? {} : { turno: { caja: { idSucursal: filtros.sucursal } } }) },
    select: {
      idRetiro: true, idTurno: true, idUsuario: true, monto: true, motivo: true, fecha: true,
      usuario: { select: { nombre: true, apellido: true } },
      turno: { select: { caja: { select: { idCaja: true, nombre: true, sucursal: { select: { nombre: true } } } } } },
    },
    orderBy: [{ fecha: 'desc' }, { idRetiro: 'desc' }],
  })
  return retiros.map(retiro => ({
    idRetiro: retiro.idRetiro, idTurno: retiro.idTurno, idUsuario: retiro.idUsuario,
    idCaja: retiro.turno.caja.idCaja, caja: retiro.turno.caja.nombre, sucursal: retiro.turno.caja.sucursal.nombre,
    fecha: fechaArgentina(retiro.fecha).slice(0, 16), responsable: `${retiro.usuario.nombre} ${retiro.usuario.apellido}`,
    monto: dinero(retiro.monto), motivo: retiro.motivo,
  }))
}

// Turnos de caja abiertos dentro del rango, con lo cobrado en cada uno.
async function consultarTurnos(filtros: FiltrosReportes): Promise<TurnoReporte[]> {
  const turnos = await prisma.turnoCaja.findMany({
    where: {
      fechaApertura: limitesDelRango(filtros),
      ...(filtros.sucursal === 'todas' ? {} : { caja: { idSucursal: filtros.sucursal } }),
    },
    select: {
      idTurno: true, fechaApertura: true, fechaCierre: true, montoInicial: true,
      efectivoEsperado: true, efectivoContado: true, idUsuarioApertura: true, idUsuarioCierre: true,
      caja: { select: { nombre: true, sucursal: { select: { nombre: true } } } },
      usuarioApertura: { select: { nombre: true, apellido: true } },
      usuarioCierre: { select: { nombre: true, apellido: true } },
      retiros: { select: { monto: true, motivo: true, fecha: true, usuario: { select: { nombre: true, apellido: true } } }, orderBy: [{ fecha: 'asc' }, { idRetiro: 'asc' }] },
    },
    orderBy: { fechaApertura: 'desc' },
  })
  if (turnos.length === 0) return []
  const cobros = await prisma.pago.groupBy({
    by: ['idTurno', 'metodo'],
    where: { idTurno: { in: turnos.map((turno) => turno.idTurno) }, pedido: { estadoPedido: { not: 'cancelado' } } },
    _sum: { monto: true },
  })
  const cobrado = (idTurno: number, metodo: string) =>
    dinero(cobros.find((fila) => fila.idTurno === idTurno && fila.metodo === metodo)?._sum.monto ?? 0)
  const nombre = (persona: { nombre: string; apellido: string } | null) => (persona ? `${persona.nombre} ${persona.apellido}` : null)

  return turnos.map((turno) => ({
    idTurno: turno.idTurno,
    caja: turno.caja.nombre,
    sucursal: turno.caja.sucursal.nombre,
    abrio: nombre(turno.usuarioApertura) ?? '',
    cerro: nombre(turno.usuarioCierre),
    cerroOtraPersona: turno.idUsuarioCierre === null ? null : turno.idUsuarioCierre !== turno.idUsuarioApertura,
    apertura: fechaArgentina(turno.fechaApertura).slice(0, 16),
    cierre: turno.fechaCierre ? fechaArgentina(turno.fechaCierre).slice(0, 16) : null,
    montoInicial: dinero(turno.montoInicial),
    efectivoCobrado: cobrado(turno.idTurno, 'efectivo'),
    transferenciaCobrada: cobrado(turno.idTurno, 'transferencia'),
    efectivoRetirado: dinero(turno.retiros.reduce((suma, retiro) => suma + retiro.monto, 0)),
    retiros: turno.retiros.map(retiro => ({ monto: dinero(retiro.monto), motivo: retiro.motivo, fecha: fechaArgentina(retiro.fecha).slice(0, 16), responsable: nombre(retiro.usuario) ?? '' })),
    efectivoEsperado: turno.efectivoEsperado,
    efectivoContado: turno.efectivoContado,
    diferencia: turno.efectivoContado !== null && turno.efectivoEsperado !== null ? dinero(turno.efectivoContado - turno.efectivoEsperado) : null,
  }))
}

