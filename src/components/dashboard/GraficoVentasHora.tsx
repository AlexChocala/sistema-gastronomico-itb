'use client'

// Ventas de hoy hora por hora, para el Dashboard. Los colores salen de los tokens del tema
// y las piezas de chart.js ya las registra GraficoReporte (Reportes usa el mismo gráfico).

import { Line } from 'react-chartjs-2'
import { token } from '@/components/reportes/GraficoReporte'
import { useTemaAplicado } from '@/components/tema/ProveedorTema'

const formatoPrecio = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
const formatoCompacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })

export function GraficoVentasHora({ desde, valores }: { desde: number; valores: number[] }) {
  useTemaAplicado()
  const acento = token('--accent')
  const maximo = Math.max(0, ...valores)
  const fondo = /^#[0-9a-f]{6}$/i.test(acento) ? `${acento}2e` : 'transparent'
  const esPico = valores.map((valor) => valor > 0 && valor === maximo)

  return (
    <div className="relative h-64 w-full">
      <Line
        key={`${desde}-${valores.join()}`}
        data={{
          labels: valores.map((_, i) => `${(desde + i) % 24} hs`),
          datasets: [{
            label: 'Ventas',
            data: valores,
            borderColor: acento,
            backgroundColor: fondo,
            fill: true,
            cubicInterpolationMode: 'monotone', // curva suave que no se hunde bajo el cero
            borderWidth: 2,
            pointBackgroundColor: acento,
            pointRadius: esPico.map((pico) => (pico ? 6 : 3)),
            pointHoverRadius: 6,
          }],
        }}
        options={{
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { displayColors: false, callbacks: { label: (item) => formatoPrecio.format(Number(item.raw)) } },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: token('--text-muted'), maxRotation: 0, autoSkip: true } },
            y: {
              beginAtZero: true,
              grid: { color: token('--border') },
              border: { display: false },
              ticks: { color: token('--text-muted'), maxTicksLimit: 5, callback: (valor) => formatoCompacto.format(Number(valor)) },
            },
          },
        }}
      />
    </div>
  )
}
