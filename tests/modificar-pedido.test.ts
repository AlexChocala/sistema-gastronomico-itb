import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PrismaClient } from '@prisma/client'
import { crearControladorPedidosInternos } from '../src/lib/pedidos/pedidos-internos'

// El PIN se guarda con una clave del servidor: las pruebas usan una propia.
process.env.NEXTAUTH_SECRET ??= 'clave-de-prueba'

const detalle = (idDetalle: number, nombre: string, cantidad: number, precioUnitario: number) => ({
  idDetalle, idProducto: idDetalle, cantidad, precioUnitario, aclaracion: null,
  producto: { nombre }, variacion: null, extras: [], componentes: [],
})

function escenario(pedido: { origenPedido?: string; estadoPedido?: string } = {}) {
  const fila = {
    idPedido: 50, idSucursal: 1, idCliente: 1, idTipoEntrega: 1, fecha: new Date('2026-10-23T23:00:00Z'),
    origenPedido: 'online', estadoPedido: 'recibido', estadoPago: 'pendiente', metodoPago: 'efectivo', direccion: null,
    referencias: null, aclaracion: null, subtotal: 27500, recargoDelivery: 500, total: 28000, idLocalidad: null,
    cliente: { nombre: 'Juan', apellido: null, telefono: null }, tipoEntrega: { nombre: 'retiro' }, localidad: null,
    detalles: [detalle(1, 'Hamburguesa', 2, 12000), detalle(2, 'Gaseosa', 1, 3500)], pagos: [],
    ...pedido,
  }
  const eventos: unknown[] = []
  type Donde = { idDetalle: number; cantidad?: number }
  const buscar = (where: Donde) => fila.detalles.findIndex((d) => d.idDetalle === where.idDetalle && d.cantidad === where.cantidad)
  const doble = {
    usuario: { findFirst: async () => ({ idUsuario: 2 }), update: async () => ({ pinIntentosFallidos: 0 }), findUnique: async () => ({ activo: true, debeCambiarContrasena: false, idSucursal: 1, rol: { nombre: 'empleado' } }) },
    negocio: { findUnique: async () => null },
    pedido: {
      findFirst: async () => structuredClone(fila),
      updateMany: async ({ data }: { data: Partial<typeof fila> }) => { Object.assign(fila, data); return { count: 1 } },
      findUniqueOrThrow: async () => structuredClone(fila),
    },
    detallePedido: {
      deleteMany: async ({ where }: { where: Donde }) => {
        const i = buscar(where)
        if (i >= 0) fila.detalles.splice(i, 1)
        return { count: i >= 0 ? 1 : 0 }
      },
      updateMany: async ({ where, data }: { where: Donde; data: { cantidad: number } }) => {
        const i = buscar(where)
        if (i >= 0) fila.detalles[i].cantidad = data.cantidad
        return { count: i >= 0 ? 1 : 0 }
      },
    },
    detallePedidoExtra: { deleteMany: async () => ({ count: 0 }) },
    detallePedidoComponente: { deleteMany: async () => ({ count: 0 }) },
    eventoPedido: { create: async ({ data }: { data: unknown }) => { eventos.push(data) } },
    $transaction: async <T>(accion: (tx: PrismaClient) => Promise<T>) => accion(doble as unknown as PrismaClient),
  }
  const controlador = crearControladorPedidosInternos(doble as unknown as PrismaClient, async () => ({ user: { idUsuario: 2 } }), async () => 1)
  const modificar = (cantidades: { idDetalle: number; cantidad: number }[]) => controlador.actualizar(new Request('http://localhost:3000/api/pedidos/50', {
    method: 'PATCH', headers: { origin: 'http://localhost:3000', 'content-type': 'application/json' },
    body: JSON.stringify({ accion: 'modificarPedido', cantidades, items: [], pin: '1234' }),
  }), '50')
  return { fila, eventos, modificar }
}

test('baja una cantidad y quita otra línea, recalculando el total con el precio ya pedido', async () => {
  const e = escenario()
  const respuesta = await e.modificar([{ idDetalle: 1, cantidad: 1 }, { idDetalle: 2, cantidad: 0 }])
  assert.equal(respuesta.status, 200)
  assert.deepEqual(e.fila.detalles.map((d) => [d.idDetalle, d.cantidad]), [[1, 1]])
  assert.equal(e.fila.subtotal, 12000)
  assert.equal(e.fila.total, 12500)
  assert.equal(e.eventos.length, 1)
})

test('no deja el pedido vacío', async () => {
  const e = escenario()
  const respuesta = await e.modificar([{ idDetalle: 1, cantidad: 0 }, { idDetalle: 2, cantidad: 0 }])
  assert.equal(respuesta.status, 400)
  assert.equal(e.fila.total, 28000)
  assert.equal(e.fila.detalles.length, 2)
})

test('rechaza una línea que no es del pedido y un pedido que ya no se puede tocar', async () => {
  assert.equal((await escenario().modificar([{ idDetalle: 99, cantidad: 1 }])).status, 409)
  for (const pedido of [{ estadoPedido: 'en_preparacion' }, { origenPedido: 'mostrador' }]) {
    const e = escenario(pedido)
    assert.equal((await e.modificar([{ idDetalle: 1, cantidad: 1 }])).status, 409)
    assert.equal(e.fila.total, 28000)
  }
})
