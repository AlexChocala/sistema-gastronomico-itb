// Ventas por hora del Dashboard: las horas se cuentan en hora de Argentina, igual que el
// horario de la sucursal. Sin dependencias de servidor.

import { ahoraEnArgentina, type Franja } from '@/lib/sucursales/horario-online'

// Horas enteras del gráfico: de `desde` a `hasta` (sin incluir), entre 0 y 24.
export type RangoHoras = { desde: number; hasta: number }

// Desde la primera apertura hasta el último cierre de hoy. Lo que pasa de medianoche queda
// afuera: esos pedidos ya son del día siguiente. Sin horario de hoy devuelve null.
export function rangoDelDia(franjas: Franja[], diaSemana: number): RangoHoras | null {
  const deHoy = franjas.filter((franja) => franja.diaSemana === diaSemana)
  if (deHoy.length === 0) return null
  const desde = Math.floor(Math.min(...deHoy.map((franja) => franja.abreMin)) / 60)
  // Incluye la hora del cierre: si cierra a las 23:00, el eje llega hasta "23 hs".
  const hasta = Math.min(24, Math.floor(Math.max(...deHoy.map((franja) => franja.cierraMin)) / 60) + 1)
  return hasta > desde ? { desde, hasta } : null
}

export function horaDe(fechaIso: string) {
  return Math.floor(ahoraEnArgentina(new Date(fechaIso)).minutos / 60)
}

// Con horario cargado, el gráfico muestra solo ese horario (una venta de prueba a la
// madrugada no tiene que estirar el eje). Sin horario, el rango sale de las ventas.
export function rangoConVentas(rango: RangoHoras | null, horasConVentas: number[]): RangoHoras | null {
  if (rango || horasConVentas.length === 0) return rango
  const primera = Math.min(...horasConVentas)
  const ultima = Math.max(...horasConVentas) + 1
  return { desde: primera, hasta: ultima }
}

export function ventasPorHora(ventas: { fecha: string; total: number }[], rango: RangoHoras): number[] {
  const valores = Array<number>(rango.hasta - rango.desde).fill(0)
  for (const venta of ventas) {
    const indice = horaDe(venta.fecha) - rango.desde
    if (indice >= 0 && indice < valores.length) valores[indice] += venta.total
  }
  return valores
}

// La hora con más ventas (la primera si empatan). Null si todavía no se vendió nada.
export function horaPico(valores: number[], desde: number): number | null {
  const maximo = Math.max(0, ...valores)
  return maximo > 0 ? desde + valores.indexOf(maximo) : null
}
