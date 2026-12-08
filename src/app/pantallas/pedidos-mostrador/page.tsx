'use client'

// Pantalla pública de Pedidos Mostrador (pestaña aparte, sin sidebar), para un monitor
// que ven los clientes. Solo muestra número y nombre de pila: nada de precios, productos
// ni datos de contacto (la API pública no los devuelve). Lee el mismo estado que cambia
// la pantalla de Cocina.
// El número es lo que el cliente busca con su ticket en la mano, así que va destacado y con
// el nombre al lado. Se listan hacia abajo y, al llenarse el alto, siguen en otra columna.

import { EstadoConexion } from '@/components/pedidos/EstadoConexion'
import { useSucursalActiva } from '@/components/sucursal/SucursalActiva'
import { LocalCerrado } from '@/components/caja/LocalCerrado'
import { useLocalAbierto } from '@/lib/caja/turnos-cliente'
import { usePedidosMostrador, type PedidoMostrador } from '@/lib/pedidos/pedidos-pantallas'

function Columna({
  titulo,
  pedidos,
  colorTitulo,
  colorNumero,
}: {
  titulo: string
  pedidos: PedidoMostrador[]
  colorTitulo: string
  colorNumero: string
}) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col gap-4 rounded-3xl bg-surface p-5">
      <h2 className={`screen-title rounded-2xl py-3 text-center ${colorTitulo}`}>{titulo}</h2>
      <ul className="flex min-h-0 flex-1 flex-col flex-wrap content-start gap-3 overflow-hidden">
        {pedidos.map((pedido) => (
          <li key={pedido.idPedido} className="flex w-80 max-w-full items-center gap-4 rounded-2xl border border-border p-2">
            <span className={`shrink-0 rounded-xl px-3 py-1 text-4xl font-bold tabular-nums ${colorNumero}`}>#{pedido.idPedido}</span>
            <span className="min-w-0 truncate text-2xl">{pedido.cliente}</span>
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
    <main className="grid h-dvh grid-rows-2 gap-6 bg-bg p-6 md:grid-cols-2 md:grid-rows-1">
      {/* Flotante, para no mover las columnas del monitor. */}
      <EstadoConexion error={error} onReintentar={() => void recargar()} className="fixed inset-x-6 bottom-6 z-10" />
      <Columna
        titulo="Preparando"
        pedidos={enPreparacion}
        colorTitulo="bg-warning-surface text-warning"
        colorNumero="bg-bg"
      />
      <Columna
        titulo="Retiralo"
        pedidos={paraRetirar}
        colorTitulo="bg-success-surface text-success"
        colorNumero="bg-success-surface text-success"
      />
    </main>
  )
}
