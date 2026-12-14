'use client'

// Pantalla pública de Pedidos Mostrador (pestaña aparte, sin sidebar), para un monitor
// que ven los clientes. Solo muestra número y nombre de pila: nada de precios, productos
// ni datos de contacto (la API pública no los devuelve). Lee el mismo estado que cambia
// la pantalla de Cocina.
// Se mira de lejos: el número (lo que el cliente busca con su ticket) y el nombre al lado, en
// lista y sin recuadros. "Retiralo" es más ancho, más grande y en verde; "Preparando" queda
// en gris. Al llenarse el alto, la lista sigue en otra columna.

import { Clock, ShoppingBag, type LucideIcon } from '@/components/icons'
import { EstadoConexion } from '@/components/pedidos/EstadoConexion'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import { LocalCerrado } from '@/components/caja/LocalCerrado'
import { useLocalAbierto } from '@/lib/caja/turnos-cliente'
import { usePedidosMostrador, type PedidoMostrador } from '@/lib/pedidos/pedidos-pantallas'

const ESTILOS = {
  preparando: {
    panel: 'bg-bg', titulo: 'bg-muted', fila: 'md:w-[calc(50%-1rem)]', numero: 'min-w-28 text-6xl text-muted', nombre: 'text-5xl text-muted',
  },
  listo: {
    panel: 'bg-surface', titulo: 'bg-success', fila: 'md:w-[calc(50%-1rem)]', numero: 'min-w-44 text-8xl text-success', nombre: 'text-6xl',
  },
}

function Columna({
  titulo,
  icono: Icono,
  pedidos,
  estilo,
}: {
  titulo: string
  icono: LucideIcon
  pedidos: PedidoMostrador[]
  estilo: (typeof ESTILOS)[keyof typeof ESTILOS]
}) {
  return (
    <section className={`flex min-h-0 min-w-0 flex-col ${estilo.panel}`}>
      <h2 className={`flex items-center gap-4 px-8 py-6 text-6xl font-semibold text-bg ${estilo.titulo}`}>
        <Icono className="size-14 shrink-0" />
        {titulo}
      </h2>
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start gap-x-8 gap-y-4 overflow-hidden px-8 py-5">
        {pedidos.map((pedido) => (
          <li key={pedido.idPedido} className={`flex w-full items-baseline gap-5 ${estilo.fila}`}>
            <span className={`shrink-0 font-bold tabular-nums ${estilo.numero}`}>{pedido.idPedido}</span>
            <span className={`min-w-0 truncate ${estilo.nombre}`}>{pedido.cliente}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// La sucursal la resuelve el servidor: el acceso del equipo (link con código) o la sesión.
export default function PedidosMostradorPage() {
  const { sucursal } = useSucursalActiva()
  const { pedidos, error, recargar } = usePedidosMostrador(sucursal?.idSucursal ?? null)
  const localAbierto = useLocalAbierto()

  // La API ya filtra: solo pedidos para retirar en el local (de caja u online), porque los
  // delivery no los busca nadie en el mostrador, y solo en preparación o listos (los
  // "recibido" no: nadie confirmó todavía que se están preparando).
  const enPreparacion = pedidos.filter((pedido) => pedido.estado === 'en_preparacion')
  const paraRetirar = pedidos.filter((pedido) => pedido.estado === 'listo')

  // Sin caja abierta y sin pedidos para retirar, la pantalla descansa.
  if (localAbierto === false && pedidos.length === 0) return <LocalCerrado titulo="Pantalla del cliente" />

  return (
    <main className="grid h-dvh grid-rows-[2fr_3fr] md:grid-cols-[2fr_3fr] md:grid-rows-1">
      {/* Flotante, para no mover las columnas del monitor. */}
      <EstadoConexion error={error} onReintentar={() => void recargar()} className="fixed inset-x-6 bottom-6 z-10" />
      <Columna titulo="Preparando" icono={Clock} pedidos={enPreparacion} estilo={ESTILOS.preparando} />
      <Columna titulo="Retiralo" icono={ShoppingBag} pedidos={paraRetirar} estilo={ESTILOS.listo} />
    </main>
  )
}
