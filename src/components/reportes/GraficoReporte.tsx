'use client'

// Gráficos de Reportes (barras, línea y circular) con chart.js. Registra solo las piezas que usa.
// Los colores salen de los tokens de styles/theme.css.

import {
  ArcElement, BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
  type Plugin, type TooltipItem,
} from 'chart.js'
import { Bar, Doughnut, Line } from 'react-chartjs-2'
import { formatear, type Formato } from '@/lib/reportes/pestanas'
import { useTemaAplicado } from '@/components/tema/ProveedorTema'

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip)

// En el servidor no hay CSS: el gráfico se dibuja recién en el navegador.
export function token(nombre: string) {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(nombre).trim()
}

// El PNG exportado conserva el fondo: las etiquetas claras del modo oscuro no se
// pierden al colocarlo sobre el papel blanco del PDF.
const fondoDeTema: Plugin = {
  id: 'fondo-del-tema',
  beforeDraw({ ctx, width, height }) {
    ctx.save()
    ctx.fillStyle = token('--surface')
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  },
}
export const plugins = [fondoDeTema]

const compacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })

// Cada barra con su número arriba, para leerlo sin buscar en el eje. Si no entra se
// abrevia ("87,2 mil") y, si tampoco, queda solo el de la mejor.
function numerosSobreBarras(formato: Formato, mejores: boolean[]): Plugin<'bar'> {
  return {
    id: 'numeros-sobre-barras',
    afterDatasetsDraw(grafico) {
      const { ctx, data, chartArea } = grafico
      const lugar = (chartArea.right - chartArea.left) / data.datasets[0].data.length - 2
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      grafico.getDatasetMeta(0).data.forEach((barra, i) => {
        const valor = Number(data.datasets[0].data[i])
        ctx.font = `${mejores[i] ? 600 : 400} 12px ${ChartJS.defaults.font.family}`
        ctx.fillStyle = token(mejores[i] ? '--text' : '--text-muted')
        let texto = valor === 0 && formato === 'precio' ? '–' : formatear(valor, formato)
        if (ctx.measureText(texto).width > lugar) texto = compacto.format(valor)
        if (ctx.measureText(texto).width <= lugar || mejores[i]) ctx.fillText(texto, barra.x, barra.y - 4)
      })
      ctx.restore()
    },
  }
}

interface GraficoReporteProps {
  // Un arreglo parte la etiqueta en líneas: ["Lun", "7/12"].
  etiquetas: (string | string[])[]
  valores: number[]
  nombreSerie: string
  formato: Formato
  horizontal?: boolean
  // Números sobre las barras y la mayor resaltada, en lugar del eje de valores.
  destacarMayor?: boolean
}

export function GraficoReporte({ etiquetas, valores, nombreSerie, formato, horizontal = false, destacarMayor = false }: GraficoReporteProps) {
  useTemaAplicado()
  const textoSuave = token('--text-muted')
  const aTexto = (valor: number) => formatear(valor, formato)
  const acento = token('--accent')
  const maximo = Math.max(0, ...valores)
  const mejores = valores.map((valor) => destacarMayor && valor > 0 && valor === maximo)
  // El mismo color, más claro, para las que no son la mayor.
  const suave = /^#[0-9a-f]{6}$/i.test(acento) ? `${acento}66` : acento

  // Las cantidades son enteras: sin esto el eje muestra 0,1 · 0,2.
  const ejeValores = {
    display: !destacarMayor,
    beginAtZero: true,
    ticks: { color: textoSuave, precision: 0, callback: (valor: string | number) => aTexto(Number(valor)) },
    grid: { color: token('--border') },
  }
  // Fechas y horas siempre horizontales; si no entran todas, se muestran algunas.
  const ejeEtiquetas = {
    ticks: horizontal ? { color: textoSuave } : {
      color: textoSuave,
      maxRotation: 0,
      autoSkip: true,
      font: ({ index }: { index: number }) => ({ weight: mejores[index] ? ('bold' as const) : ('normal' as const) }),
    },
    grid: { display: false },
  }

  return (
    <div className="relative h-72 w-full">
      <Bar
        // El plugin de números lee las mayores al crear el gráfico: cambia la clave si cambian los datos.
        key={destacarMayor ? valores.join() : undefined}
        plugins={destacarMayor ? [...plugins, numerosSobreBarras(formato, mejores)] : plugins}
        data={{
          labels: etiquetas,
          datasets: [{
            label: nombreSerie,
            data: valores,
            backgroundColor: destacarMayor ? mejores.map((mejor) => (mejor ? acento : suave)) : acento,
            borderRadius: 6,
            maxBarThickness: 48,
          }],
        }}
        options={{
          maintainAspectRatio: false,
          indexAxis: horizontal ? 'y' : 'x',
          layout: { padding: { top: destacarMayor ? 20 : 0 } },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (item: { raw: unknown }) => `${nombreSerie}: ${aTexto(item.raw as number)}` } },
          },
          scales: horizontal ? { x: ejeValores, y: ejeEtiquetas } : { x: ejeEtiquetas, y: ejeValores },
        }}
      />
    </div>
  )
}

// Una curva con área: se ve de un vistazo a qué hora sube el movimiento. El punto de la
// mayor es más grande y cada punto lleva su número.
export function GraficoLinea({ etiquetas, valores, nombreSerie }: { etiquetas: string[]; valores: number[]; nombreSerie: string }) {
  useTemaAplicado()
  const acento = token('--accent')
  const maximo = Math.max(0, ...valores)
  const mejores = valores.map((valor) => valor > 0 && valor === maximo)
  const fondo = /^#[0-9a-f]{6}$/i.test(acento) ? `${acento}2e` : 'transparent'

  return (
    <div className="relative h-64 w-full">
      <Line
        key={valores.join()}
        plugins={[...plugins, numerosSobrePuntos(mejores)]}
        data={{
          labels: etiquetas,
          datasets: [{
            label: nombreSerie,
            data: valores,
            borderColor: acento,
            backgroundColor: fondo,
            fill: true,
            // Curva suave, igual que el gráfico del Dashboard.
            cubicInterpolationMode: 'monotone', // curva suave que no se hunde bajo el cero
            borderWidth: 2,
            pointBackgroundColor: acento,
            pointRadius: mejores.map((mejor) => (mejor ? 6 : 3)),
            pointHoverRadius: 6,
          }],
        }}
        options={{
          maintainAspectRatio: false,
          layout: { padding: { top: 28 } },
          plugins: { legend: { display: false } },
          scales: {
            x: {
              offset: true,
              grid: { display: false },
              ticks: {
                color: token('--text-muted'),
                maxRotation: 0,
                autoSkip: true,
                font: ({ index }: { index: number }) => ({ weight: mejores[index] ? ('bold' as const) : ('normal' as const) }),
              },
            },
            y: { display: false, beginAtZero: true },
          },
        }}
      />
    </div>
  )
}

function numerosSobrePuntos(mejores: boolean[]): Plugin<'line'> {
  return {
    id: 'numeros-sobre-puntos',
    afterDatasetsDraw(grafico) {
      const { ctx, data } = grafico
      ctx.save()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      grafico.getDatasetMeta(0).data.forEach((punto, i) => {
        ctx.font = `${mejores[i] ? 600 : 400} 13px ${ChartJS.defaults.font.family}`
        ctx.fillStyle = token(mejores[i] ? '--text' : '--text-muted')
        ctx.fillText(String(data.datasets[0].data[i]), punto.x, punto.y - 11)
      })
      ctx.restore()
    },
  }
}

// El porcentaje va en la leyenda: con solo el nombre no se ve cuánto pesa cada parte.
export function GraficoCircular({ etiquetas, valores, formato }: { etiquetas: string[]; valores: number[]; formato: Formato }) {
  useTemaAplicado()
  const total = valores.reduce((suma, valor) => suma + valor, 0)
  const conPorcentaje = etiquetas.map((etiqueta, i) => `${etiqueta} ${total > 0 ? Math.round((valores[i] / total) * 100) : 0}%`)

  return (
    <div className="relative mx-auto h-64 w-full">
      <Doughnut
        plugins={plugins}
        data={{
          labels: conPorcentaje,
          datasets: [{
            data: valores,
            backgroundColor: ['--accent', '--info', '--success', '--warning', '--order-delivered'].map(token),
            borderColor: token('--surface'),
          }],
        }}
        options={{
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { color: token('--text-muted'), boxWidth: 12, padding: 8 } },
            tooltip: { callbacks: { label: (item: TooltipItem<'doughnut'>) => formatear(item.raw as number, formato) } },
          },
        }}
      />
    </div>
  )
}
