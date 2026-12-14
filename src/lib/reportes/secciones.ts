// Las pestañas que se ven en Reportes: cada una junta varias tablas de pestanas.ts, y el
// PDF lleva las mismas. Sin React ni imports de servidor.

import { fechasDelAtajo } from './fechas'
import { PESTANAS, estaVacia, type IdPestana, type Pestana, type Valor } from './pestanas'
import type { Agrupacion, DatosReportes } from './tipos'

export type IdSeccion = 'ventas' | 'productos' | 'compras' | 'pedidos' | 'caja'
export type Seccion = { id: IdSeccion; titulo: string; tablas: IdPestana[] }

export const SECCIONES: Seccion[] = [
  { id: 'ventas', titulo: 'Ventas', tablas: ['periodo', 'horario', 'sucursales', 'demanda'] },
  { id: 'productos', titulo: 'Productos', tablas: ['productos', 'combos'] },
  { id: 'compras', titulo: 'Cómo te compran', tablas: ['pago', 'origen', 'entrega'] },
  { id: 'pedidos', titulo: 'Pedidos', tablas: ['pedidos'] },
  { id: 'caja', titulo: 'Caja', tablas: ['turnos', 'retiros'] },
]

// Las horas y los días sin pedidos no se muestran: solo agregan filas en cero.
const SIN_CEROS: IdPestana[] = ['periodo', 'horario']

export function filasDe(pestana: Pestana, datos: DatosReportes, agrupacion: Agrupacion): Valor[][] {
  const filas = pestana.filas(datos, agrupacion)
  return SIN_CEROS.includes(pestana.id) ? filas.filter((fila) => fila[1] !== 0) : filas
}

export function tablasDeSeccion(seccion: Seccion, datos: DatosReportes, agrupacion: Agrupacion) {
  return seccion.tablas.flatMap((id) => {
    const pestana = PESTANAS.find((p) => p.id === id)!
    if ((pestana.disponible && !pestana.disponible(datos)) || estaVacia(id, datos)) return []
    return [{ pestana, filas: filasDe(pestana, datos, agrupacion) }]
  })
}

const DIA_MS = 24 * 60 * 60 * 1000
const nombreDia = new Intl.DateTimeFormat('es-AR', { weekday: 'long', timeZone: 'UTC' })
const nombreMes = new Intl.DateTimeFormat('es-AR', { month: 'long', timeZone: 'UTC' })
const aFecha = (dia: string) => new Date(dia + 'T00:00:00Z')
const aDia = (fecha: Date) => fecha.toISOString().slice(0, 10)
const sumarDias = (dia: string, dias: number) => aDia(new Date(aFecha(dia).getTime() + dias * DIA_MS))
const diaMes = (dia: string) => `${Number(dia.slice(8))}/${Number(dia.slice(5, 7))}`
const mesCorto = (dia: string) => nombreMes.format(aFecha(dia)).slice(0, 3)
const capitalizar = (texto: string) => texto[0].toUpperCase() + texto.slice(1)

// Qué días se dibujan: con "Hoy" los últimos 7 (para comparar); la semana y el mes se
// muestran enteros, aunque todavía falten días.
export function rangoDibujado(rango: 'hoy' | 'semana' | 'mes' | 'elegir', desde: string, hasta: string) {
  if (rango === 'hoy') return { desde: sumarDias(hasta, -6), hasta }
  if (rango === 'semana') return { desde, hasta: sumarDias(desde, 6) }
  if (rango === 'mes') return { desde, hasta: aDia(new Date(Date.UTC(Number(desde.slice(0, 4)), Number(desde.slice(5, 7)), 0))) }
  return { desde, hasta }
}

export type Barra = { etiqueta: string[]; nombre: string; total: number }

// Una barra por día, semana o mes, incluidos los que no vendieron. Hasta 10 días va por
// día; más largo, por semana, recortada a las fechas elegidas.
export function barrasDePeriodo(
  ventas: DatosReportes['ventasPorPeriodo'], agrupacion: Agrupacion, { desde, hasta }: { desde: string; hasta: string },
): { unidad: 'día' | 'semana' | 'mes'; barras: Barra[] } {
  const semana = (dia: string, fin: string) => {
    const mismoMes = dia.slice(0, 7) === fin.slice(0, 7)
    const corta = (fecha: string) => `${Number(fecha.slice(8))} ${mesCorto(fecha)}`
    const texto = dia === fin ? (dia === fechasDelAtajo('hoy').desde ? 'Hoy' : corta(dia))
      : `${mismoMes ? Number(dia.slice(8)) : corta(dia)} al ${corta(fin)}`
    return { etiqueta: [texto], nombre: dia === fin ? texto : `del ${texto}` }
  }

  if (agrupacion === 'mes') {
    return {
      unidad: 'mes',
      barras: ventas.map((f) => {
        const mes = nombreMes.format(aFecha(f.periodo + '-01'))
        return { etiqueta: [capitalizar(mes.slice(0, 3)), f.periodo.slice(0, 4)], nombre: mes, total: f.totalVendido }
      }),
    }
  }
  if (agrupacion === 'semana') {
    return {
      unidad: 'semana',
      barras: ventas.map((f) => ({
        ...semana(f.periodo < desde ? desde : f.periodo, sumarDias(f.periodo, 6) > hasta ? hasta : sumarDias(f.periodo, 6)),
        total: f.totalVendido,
      })),
    }
  }

  const totales = new Map(ventas.map((f) => [f.periodo, f.totalVendido]))
  const dias: string[] = []
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia)

  if (dias.length <= 10) {
    return {
      unidad: 'día',
      barras: dias.map((dia) => {
        const nombre = nombreDia.format(aFecha(dia))
        return { etiqueta: [capitalizar(nombre.slice(0, 3)), diaMes(dia)], nombre, total: totales.get(dia) ?? 0 }
      }),
    }
  }
  const semanas: string[][] = []
  for (const dia of dias) {
    if (semanas.length === 0 || aFecha(dia).getUTCDay() === 1) semanas.push([])
    semanas[semanas.length - 1].push(dia)
  }
  return {
    unidad: 'semana',
    barras: semanas.map((grupo) => ({
      ...semana(grupo[0], grupo[grupo.length - 1]),
      total: grupo.reduce((suma, dia) => suma + (totales.get(dia) ?? 0), 0),
    })),
  }
}

// Todas las horas desde la primera venta hasta la última, también las que quedaron en cero.
export function horasConVentas(ventas: DatosReportes['ventasPorHora']) {
  const conPedidos = ventas.filter((f) => f.cantidadPedidos > 0)
  if (conPedidos.length === 0) return []
  return ventas.filter((f) => f.hora >= conPedidos[0].hora && f.hora <= conPedidos[conPedidos.length - 1].hora)
}

// Los pedidos por franjas de 2 horas: hora por hora el gráfico queda lleno de picos y ceros.
export function franjasHorarias(ventas: DatosReportes['ventasPorHora']) {
  const horas = horasConVentas(ventas)
  if (horas.length === 0) return []
  const franjas: { desde: number; hasta: number; cantidadPedidos: number }[] = []
  for (let desde = horas[0].hora - (horas[0].hora % 2); desde <= horas[horas.length - 1].hora; desde += 2) {
    const cantidadPedidos = horas.filter((f) => f.hora >= desde && f.hora < desde + 2)
      .reduce((suma, f) => suma + f.cantidadPedidos, 0)
    franjas.push({ desde, hasta: desde + 2, cantidadPedidos })
  }
  return franjas
}

// "4 Pollo · 3 Humita" por combo. Si todo empieza igual ("Empanada de …") no se repite.
export function contenidoDeCombos(componentes: DatosReportes['componentesVendidos']) {
  const porCombo = new Map<string, DatosReportes['componentesVendidos']>()
  for (const parte of componentes) porCombo.set(parte.combo, [...(porCombo.get(parte.combo) ?? []), parte])
  return new Map([...porCombo].map(([combo, partes]) => {
    const comienzo = /^.+? de /.exec(partes[0].producto)?.[0]
    const recortar = comienzo && partes.length > 1 && partes.every((p) => p.producto.startsWith(comienzo)) ? comienzo.length : 0
    return [combo, partes.map((p) => `${p.unidades} ${p.producto.slice(recortar)}`).join(' · ')]
  }))
}
