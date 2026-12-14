'use client'

// Menú "Exportar" de Reportes: PDF de la pestaña visible y Excel con todos los reportes.
// En "Detalle de pedidos" suma los datos del listado (CSV, CSV sin encabezado y JSON).

import { MenuExportar } from '@/components/ui/MenuExportar'
import { exportarExcel } from '@/lib/reportes/exportar-excel'
import { exportarPdf, type NegocioReporte, type TablaPdf } from '@/lib/reportes/exportar-pdf'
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
  filtroRetiros?: string
}

interface ExportarReporteProps {
  datos: DatosReportes
  // La pestaña visible: su nombre y las tablas que tienen datos.
  titulo: string
  tablas: TablaPdf[]
  agrupacion: Agrupacion
  contexto: ContextoDescarga
  deshabilitado: boolean
  obtenerImagenesGraficos: () => (string | null)[]
}

// "Cómo te compran" → "como-te-compran"
function aNombreDeArchivo(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')
}

export function ExportarReporte({ datos, titulo, tablas, agrupacion, contexto, deshabilitado, obtenerImagenesGraficos }: ExportarReporteProps) {
  const { negocio, periodo, sucursal, sufijoArchivo, filtroPedidos, filtroRetiros } = contexto
  const filtro = filtroPedidos ?? filtroRetiros
  const sufijoDescarga = filtro ? `${sufijoArchivo}_filtrado` : sufijoArchivo
  const periodoPdf = filtro ? `${periodo} · ${filtro}` : periodo
  const sinDatos = deshabilitado || tablas.length === 0

  const grupos: GrupoExportar[] = [
    {
      titulo: 'Para leer o imprimir',
      opciones: [
        {
          texto: 'PDF de esta pestaña',
          generar: () =>
            exportarPdf({
              negocio, titulo, tablas, resumen: datos.resumen, periodo: periodoPdf, sucursal,
              imagenes: obtenerImagenesGraficos(),
              nombreArchivo: `reporte-${aNombreDeArchivo(titulo)}_${sufijoDescarga}.pdf`,
            }),
        },
        {
          texto: 'Excel con todos los reportes',
          generar: () => exportarExcel({ negocio, datos, agrupacion, periodo, sucursal, filtroPedidos, filtroRetiros, nombreArchivo: `reportes_${sufijoDescarga}.xlsx` }),
        },
      ],
    },
  ]

  const detalle = tablas.find((tabla) => tabla.pestana.id === 'pedidos')
  if (detalle) {
    grupos.push(...gruposDatosDelListado(
      `pedidos_${sufijoDescarga}`,
      detalle.pestana.columnas.map((columna) => columna.titulo),
      () => ({ filas: detalle.filas, json: datos.pedidos }),
    ))
  }

  return (
    <div className="flex justify-end">
      <MenuExportar grupos={grupos} deshabilitado={sinDatos} />
    </div>
  )
}
