// PDF de la pestaña visible de Reportes: encabezado con el negocio, datos del reporte,
// resumen y cada tabla con su gráfico. jspdf y jspdf-autotable se cargan recién al exportar.

import { momentoEnArgentina } from './fechas'
import { formatear, type Pestana, type Valor } from './pestanas'
import type { ResumenVentas } from './tipos'

export type NegocioReporte = { nombre: string; descripcion: string | null }

export type TablaPdf = { pestana: Pestana; filas: Valor[][] }

type OpcionesPdf = {
  negocio: NegocioReporte
  titulo: string
  // La primera va sin título propio; las demás, debajo con el suyo.
  tablas: TablaPdf[]
  resumen: ResumenVentas
  // Textos del encabezado, ej. "Del 01/09/2026 al 28/09/2026" y "Avellaneda".
  periodo: string
  sucursal: string
  // PNG de los gráficos como se ven en pantalla, en el orden de las tablas.
  imagenes: (string | null)[]
  nombreArchivo: string
}

const MARGEN = 14
const ALTO_MAXIMO_GRAFICO = 90
const GRIS: [number, number, number] = [82, 82, 91]

export async function exportarPdf({ negocio, titulo, tablas, resumen, periodo, sucursal, imagenes, nombreArchivo }: OpcionesPdf) {
  const principal = tablas[0].pestana
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const acento = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  const textoSobreAcento = getComputedStyle(document.documentElement).getPropertyValue('--on-brand').trim()

  const doc = new jsPDF({ orientation: principal.columnas.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' })
  const anchoUtil = doc.internal.pageSize.getWidth() - MARGEN * 2

  // Negocio: nombre grande y descripción chica.
  let y = 18
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(negocio.nombre, MARGEN, y)
  doc.setFont('helvetica', 'normal')
  if (negocio.descripcion) {
    doc.setFontSize(10)
    doc.setTextColor(...GRIS)
    const lineas: string[] = doc.splitTextToSize(negocio.descripcion, anchoUtil)
    doc.text(lineas, MARGEN, y + 6)
    y += 6 + (lineas.length - 1) * 4.5
  }
  y += 5
  doc.setDrawColor(acento)
  doc.setLineWidth(0.5)
  doc.line(MARGEN, y, MARGEN + anchoUtil, y)

  // Reporte: título, sucursal, período, cuándo se generó y resumen.
  y += 9
  doc.setTextColor(0, 0, 0)
  doc.setFontSize(14)
  doc.text(titulo, MARGEN, y)
  doc.setFontSize(10)
  doc.setTextColor(...GRIS)
  for (const linea of [
    `Sucursal: ${sucursal}`,
    `Período: ${periodo}${principal.id === 'turnos' ? '' : principal.id === 'pedidos' ? ' · Pedidos registrados' : ' · Pedidos pagados'}`,
    `Generado el ${momentoEnArgentina()}`,
  ]) {
    y += 5.5
    doc.text(linea, MARGEN, y)
  }
  y += 7
  doc.setTextColor(0, 0, 0)
  doc.text(
    `Total vendido: ${formatear(resumen.totalVendido, 'precio')}    ` +
      `Pedidos pagados: ${formatear(resumen.cantidadPedidos, 'numero')}    ` +
      `Ticket promedio: ${formatear(resumen.ticketPromedio, 'precio')}`,
    MARGEN,
    y,
  )

  y += 7

  tablas.forEach(({ pestana, filas }, indice) => {
    if (indice > 0) {
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
      if (y > doc.internal.pageSize.getHeight() - 30) {
        doc.addPage()
        y = 18
      }
      doc.setFontSize(12)
      doc.setTextColor(0, 0, 0)
      doc.text(pestana.titulo, MARGEN, y)
      y += 4
    }
    const imagen = imagenes[indice]
    if (imagen) {
      const { width, height } = doc.getImageProperties(imagen)
      const alto = Math.min((anchoUtil * height) / width, ALTO_MAXIMO_GRAFICO)
      const ancho = (alto * width) / height
      if (y + alto > doc.internal.pageSize.getHeight() - MARGEN) {
        doc.addPage()
        y = 18
      }
      doc.addImage(imagen, 'PNG', MARGEN, y, ancho, alto)
      y += alto + 6
    }
    autoTable(doc, {
      startY: y,
      margin: { left: MARGEN, right: MARGEN },
      head: [pestana.columnas.map((columna) => columna.titulo)],
      body: filas.map((fila) => fila.map((valor, i) => formatear(valor, pestana.columnas[i].formato))),
      // El detalle tiene más columnas: reduce tamaño y márgenes internos para no cortar palabras.
      styles: pestana.id === 'pedidos' ? { fontSize: 6.5, cellPadding: 1 } : { fontSize: 9 },
      headStyles: { fillColor: acento, textColor: textoSobreAcento },
      // Números a la derecha, también en el encabezado.
      didParseCell: ({ cell, column }) => {
        cell.styles.halign = pestana.columnas[column.index].formato === 'texto' ? 'left' : 'right'
      },
    })
  })

  doc.save(nombreArchivo)
}
