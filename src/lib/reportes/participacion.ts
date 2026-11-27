// Qué hizo cada persona del personal en los pedidos: cobrar, cancelar o modificar. En
// Caja el pedido se carga y se cobra en el mismo paso, por eso no hay un "registrado por".
// Lo usan la tabla, las descargas, el buscador y el filtro por empleado.

import type { CambioPedido, PedidoReporte, Persona } from './tipos'

const SIN_REGISTRO = 'Sin registro'

// Un pedido sin cobrar no tiene cobrador; uno pagado sin usuario es anterior a este registro.
export function textoCobradoPor(pedido: PedidoReporte) {
  if (pedido.cobradoPor.length) return pedido.cobradoPor.map((persona) => persona.nombre).join(', ')
  return pedido.estadoPago === 'pagado' ? SIN_REGISTRO : '-'
}

const VERBOS: Record<CambioPedido['tipo'], string> = { cancelacion: 'Canceló', modificacion: 'Modificó' }

export function textoCambios(pedido: PedidoReporte) {
  if (!pedido.cambios.length) return '-'
  return pedido.cambios
    .map((cambio) => `${VERBOS[cambio.tipo]} ${cambio.persona?.nombre ?? SIN_REGISTRO}${cambio.motivo ? `: ${cambio.motivo}` : ''}`)
    .join(' · ')
}

// Quienes hicieron algo en estos pedidos, por orden alfabético. Si dos tienen el mismo
// nombre se les agrega su número de usuario para poder distinguirlos.
export function empleadosDe(pedidos: PedidoReporte[]): Persona[] {
  const porId = new Map<number, Persona>()
  for (const pedido of pedidos) {
    for (const persona of [...pedido.cobradoPor, ...pedido.cambios.map((cambio) => cambio.persona)]) {
      if (persona) porId.set(persona.idUsuario, persona)
    }
  }
  const personas = [...porId.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.idUsuario - b.idUsuario)
  return personas.map((persona) => (personas.some((otra) => otra !== persona && otra.nombre === persona.nombre)
    ? { ...persona, nombre: `${persona.nombre} (usuario ${persona.idUsuario})` }
    : persona))
}

function participacion(pedido: PedidoReporte, idUsuario: number) {
  const hizo = (tipo: CambioPedido['tipo']) => pedido.cambios.some((c) => c.tipo === tipo && c.persona?.idUsuario === idUsuario)
  return {
    cobro: pedido.cobradoPor.some((persona) => persona.idUsuario === idUsuario),
    cancelacion: hizo('cancelacion'),
    modificacion: hizo('modificacion'),
  }
}

export function pedidosDeEmpleado(pedidos: PedidoReporte[], idUsuario: number) {
  return pedidos.filter((pedido) => Object.values(participacion(pedido, idUsuario)).some(Boolean))
}

// En cuántos pedidos hizo cada cosa. Un mismo pedido puede contar en más de una.
export function resumenDeEmpleado(pedidos: PedidoReporte[], idUsuario: number) {
  const todas = pedidos.map((pedido) => participacion(pedido, idUsuario))
  const contar = (accion: keyof ReturnType<typeof participacion>) => todas.filter((p) => p[accion]).length
  return `Cobró ${contar('cobro')} · Canceló ${contar('cancelacion')} · Modificó ${contar('modificacion')}`
}
