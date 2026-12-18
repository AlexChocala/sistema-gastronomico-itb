'use client'

// "Demanda esperada" con chart.js (burbujas): días (de lunes a domingo) por horas.
// Cuanto más grande el círculo, más pedidos suelen entrar en esa franja.

import type { TooltipItem } from 'chart.js'
import { Bubble } from 'react-chartjs-2'
import { useTemaAplicado } from '@/components/tema/ProveedorTema'
import { DIAS_SEMANA, formatear } from '@/lib/reportes/pestanas'
import type { DemandaEsperada } from '@/lib/reportes/tipos'
import { plugins, token } from './GraficoReporte'

const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0]
const RADIO_MAXIMO = 16

export function MapaDemanda({ demanda, titulo = 'Demanda esperada', nota = 'Promedio por día y hora del período elegido: cuanto más grande el círculo, más pedidos suelen entrar.' }: {
  demanda: DemandaEsperada[]
  titulo?: React.ReactNode
  nota?: string
}) {
  useTemaAplicado()
  const dias = ORDEN_DIAS.filter((dia) => demanda.some((d) => d.diaSemana === dia))
  const horas = demanda.map((d) => d.hora)
  const maximo = Math.max(...demanda.map((d) => d.promedioPedidos))
  const textoSuave = token('--text-muted')
  // El área del círculo, no el radio, es proporcional a los pedidos.
  const puntos = demanda.map((d) => ({
    x: d.hora,
    y: dias.indexOf(d.diaSemana),
    r: Math.max(4, Math.sqrt(d.promedioPedidos / maximo) * RADIO_MAXIMO),
  }))

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg text-text">{titulo}</h2>
      <p className="text-sm text-muted">{nota}</p>
      <div className="relative w-full" style={{ height: `${dias.length * 2.75 + 3}rem` }}>
        <Bubble
          plugins={plugins}
          data={{ datasets: [{ label: 'Pedidos promedio', data: puntos, backgroundColor: token('--accent') }] }}
          options={{
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (item: TooltipItem<'bubble'>) => {
                    const { diaSemana, hora, promedioPedidos } = demanda[item.dataIndex]
                    return `${DIAS_SEMANA[diaSemana]} ${hora} h: ${formatear(promedioPedidos, 'numero')} pedidos en promedio`
                  },
                },
              },
            },
            scales: {
              x: {
                min: Math.min(...horas) - 0.5,
                max: Math.max(...horas) + 0.5,
                afterBuildTicks: (eje) => {
                  eje.ticks = [...new Set(horas)].sort((a, b) => a - b).map((value) => ({ value }))
                },
                ticks: { color: textoSuave, maxRotation: 0, callback: (valor) => `${valor} h` },
                grid: { display: false },
              },
              y: {
                min: -0.5,
                max: dias.length - 0.5,
                reverse: true,
                afterBuildTicks: (eje) => {
                  eje.ticks = dias.map((_, value) => ({ value }))
                },
                ticks: { color: textoSuave, callback: (valor) => DIAS_SEMANA[dias[Number(valor)]] },
                grid: { color: token('--border') },
              },
            },
          }}
        />
      </div>
    </section>
  )
}
