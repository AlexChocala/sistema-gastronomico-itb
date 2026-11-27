'use client'

// Menú "Exportar" de Reportes: PDF de la pestaña visible y Excel con todos los reportes.
// En "Detalle de pedidos" suma los datos del listado (CSV, CSV sin encabezado y JSON).

import { MenuExportar } from '@/components/ui/MenuExportar'
import { exportarExcel } from '@/lib/reportes/exportar-excel'
import { exportarPdf, type NegocioReporte } from '@/lib/reportes/exportar-pdf'
import { estaVacia, type Pestana, type Valor } from '@/lib/reportes/pestanas'
import type { Agrupacion, DatosReportes } from '@/lib/reportes/tipos'
import { gruposDatosDelListado, type GrupoExportar } from '@/lib/utils/exportar'

export type ContextoDescarga = {
  negocio: NegocioReporte
  // Textos del encabezado, ej. "Del 01/09/2026 al 28/09/2026" y "Todas las sucursales".
  periodo: string
  sucursal: string
  // Final de los nombres de archivo, ej. "2026-09-01_2026-09-28".
  sufijoArchivo: string
  // Solo se aplica al detalle; los otros reportes conservan el período completo.
  filtroPedidos?: string
}

interface ExportarReporteProps {
  datos: DatosReportes
  pestana: Pestana
  filas: Valor[][]
  agrupacion: Agrupacion
  contexto: ContextoDescarga
  deshabilitado: boolean
  obtenerImagenGrafico: () => string | null
}

// "Ventas por período" → "ventas-por-periodo"
function aNombreDeArchivo(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')
}

export function ExportarReporte({ datos, pestana, filas, agrupacion, contexto, deshabilitado, obtenerImagenGrafico }: ExportarReporteProps) {
  const { negocio, periodo, sucursal, sufijoArchivo, filtroPedidos } = contexto
  const sufijoDescarga = filtroPedidos ? `${sufijoArchivo}_filtrado` : sufijoArchivo
  const periodoPdf = filtroPedidos ? `${periodo} · ${filtroPedidos}` : periodo
  const sinDatos = deshabilitado || estaVacia(pestana.id, datos)

  const grupos: GrupoExportar[] = [
    {
      titulo: 'Para leer o imprimir',
      opciones: [
        {
          texto: 'PDF de esta pestaña',
          generar: () =>
            exportarPdf({
              negocio, pestana, filas, resumen: datos.resumen, periodo: periodoPdf, sucursal,
              imagenGrafico: obtenerImagenGrafico(),
              nombreArchivo: `reporte-${aNombreDeArchivo(pestana.titulo)}_${sufijoDescarga}.pdf`,
            }),
        },
        {
          texto: 'Excel con todos los reportes',
          generar: () => exportarExcel({ negocio, datos, agrupacion, periodo, sucursal, filtroPedidos, nombreArchivo: `reportes_${sufijoDescarga}.xlsx` }),
        },
      ],
    },
  ]

  if (pestana.id === 'pedidos') {
    grupos.push(...gruposDatosDelListado(
      `pedidos_${sufijoDescarga}`,
      pestana.columnas.map((columna) => columna.titulo),
      () => ({ filas, json: datos.pedidos }),
    ))
  }

  return (
    <div className="flex justify-end">
      <MenuExportar grupos={grupos} deshabilitado={sinDatos} />
    </div>
  )
}
