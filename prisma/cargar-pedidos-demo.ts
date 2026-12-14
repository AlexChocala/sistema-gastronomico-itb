import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { planPedidosDemo, type SucursalDemo } from '../src/lib/pedidos/datos-demo'
import { obtenerReglas } from '../src/lib/negocio/modo'
import { calcularLineas, detallesDe } from '../src/lib/pedidos/pedidos-online'

const argumentos = process.argv.slice(2)
if (argumentos.some(a => a !== '--aplicar' && !/^--(cantidad|dias)=\d+$/.test(a))) throw new Error('Opciones: --cantidad=10 --dias=7 y, solo para guardar, --aplicar.')
const cantidad = Number(argumentos.find(a => a.startsWith('--cantidad='))?.split('=')[1] ?? 10)
const dias = Number(argumentos.find(a => a.startsWith('--dias='))?.split('=')[1] ?? 7)
const aplicar = argumentos.includes('--aplicar')
const conexion = process.env.DIRECT_URL ?? process.env.DATABASE_URL
if (!conexion) throw new Error('Falta configurar la conexión del proyecto.')
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: conexion }) })
const lote = 'DEMO_PEDIDOS_20261210'

async function main() {
  planPedidosDemo([], new Date(), cantidad, dias)
  const reglas = await obtenerReglas(db)
  const tipoEntrega = await db.tipoEntrega.findUnique({ where: { nombre: 'retiro' } })
  if (!tipoEntrega) throw new Error('No está configurado el tipo de entrega Retiro.')
  const sucursales = await db.sucursal.findMany({ where: { activa: true }, select: { idSucursal: true, nombre: true, activa: true }, orderBy: { idSucursal: 'asc' } })
  const entradas: SucursalDemo[] = []
  for (const sucursal of sucursales) {
    const usuarios = await db.usuario.findMany({
      where: { activo: true, debeCambiarContrasena: false, OR: [
        { idSucursal: sucursal.idSucursal, rol: { nombre: { in: ['supervisor', 'empleado'] } } },
        ...(reglas.adminCobra ? [{ rol: { nombre: 'admin' } }] : []),
      ] }, select: { idUsuario: true }, orderBy: { idUsuario: 'asc' }, take: 1,
    })
    const productos = await db.producto.findMany({
      where: {
        activo: true, categoria: { activa: true }, gruposCombo: { none: {} },
        sucursales: { some: { idSucursal: sucursal.idSucursal, disponible: true, pausadoLocal: false } },
        OR: [{ variaciones: { none: {} } }, { variaciones: { some: { disponible: true } } }],
      },
      select: { idProducto: true, precio: true, variaciones: { where: { disponible: true }, orderBy: [{ precioAdicional: 'asc' }, { idVariacion: 'asc' }], take: 1, select: { idVariacion: true, precioAdicional: true } } },
      orderBy: { idProducto: 'asc' },
    })
    entradas.push({ ...sucursal, idUsuario: usuarios[0]?.idUsuario ?? null, productos: productos.map(p => ({ ...p, variacion: p.variaciones[0] ?? null })) })
  }
  const plan = planPedidosDemo(entradas, new Date(), cantidad, dias)
  console.log(aplicar ? 'Carga de pedidos DEMO (sin modificar cajas ni pedidos existentes).' : 'VISTA PREVIA: no se guardará ningún dato.')
  let creados = 0, existentes = 0, previstos = 0
  for (const grupo of plan) {
    console.log(`${grupo.sucursal.nombre}: ${grupo.omitida ?? `${grupo.pedidos.filter(p => p.entregado).length} entregados y ${grupo.pedidos.filter(p => !p.entregado).length} pendientes`}`)
    for (const pedido of grupo.pedidos) {
      const marca = `${lote}_S${grupo.sucursal.idSucursal}_P${pedido.indice}`
      if (await db.pedido.findFirst({ where: { idSucursal: grupo.sucursal.idSucursal, aclaracion: marca }, select: { idPedido: true } })) { existentes++; continue }
      previstos++
      if (!aplicar) continue
      await db.$transaction(async tx => {
        const activa = await tx.sucursal.findUnique({ where: { idSucursal: grupo.sucursal.idSucursal }, select: { activa: true } })
        if (!activa?.activa) throw new Error('Una sucursal fue desactivada durante la carga. Volvé a ejecutar la vista previa.')
        const responsable = await tx.usuario.findUnique({ where: { idUsuario: grupo.sucursal.idUsuario! }, select: { activo: true, debeCambiarContrasena: true, idSucursal: true, rol: { select: { nombre: true } } } })
        const actuales = await obtenerReglas(tx)
        if (!responsable?.activo || responsable.debeCambiarContrasena
          || !(responsable.rol.nombre === 'admin' ? actuales.adminCobra : responsable.idSucursal === grupo.sucursal.idSucursal && ['empleado', 'supervisor'].includes(responsable.rol.nombre))) throw new Error('Cambió el personal habilitado. Volvé a revisar el plan.')
        if (await tx.pedido.findFirst({ where: { idSucursal: grupo.sucursal.idSucursal, aclaracion: marca }, select: { idPedido: true } })) return
        const lineas = await calcularLineas(tx, grupo.sucursal.idSucursal, [{ idProducto: pedido.producto.idProducto, cantidad: pedido.cantidad, idVariacion: pedido.producto.variacion?.idVariacion ?? null, extras: [] }])
        if (lineas.total !== pedido.total) throw new Error('Cambió el catálogo. Volvé a ejecutar la vista previa.')
        const cliente = await tx.cliente.create({ data: { nombre: 'Cliente Demo', apellido: `Prueba ${pedido.indice}`, telefono: '0000000000' } })
        // Ningún envío, comprobante ni movimiento de caja: son pedidos online de
        // demostración. El teléfono ficticio nunca se usa para contactar a nadie.
        await tx.pedido.create({ data: {
          fecha: pedido.fecha, origenPedido: 'online', estadoPedido: pedido.estado,
          estadoPago: pedido.entregado ? 'pagado' : 'pendiente', metodoPago: pedido.entregado ? 'transferencia' : 'efectivo',
          fechaEnCocina: pedido.fecha, fechaListo: ['listo', 'entregado'].includes(pedido.estado) ? pedido.fecha : null,
          aclaracion: marca, subtotal: pedido.total, total: pedido.total, recargoDelivery: 0,
          idSucursal: grupo.sucursal.idSucursal, idTipoEntrega: tipoEntrega.idTipoEntrega,
          idCliente: cliente.idCliente,
          detalles: { create: detallesDe(lineas.lineas) },
          ...(pedido.entregado ? { pagos: { create: { metodo: 'transferencia', monto: pedido.total, fecha: pedido.fecha, idUsuario: grupo.sucursal.idUsuario } } } : {}),
        } })
        creados++
      }, { isolationLevel: 'Serializable' })
    }
  }
  console.log(aplicar ? `${creados} pedidos creados. ${existentes} pedidos del lote ya existían y se conservaron.` : `${previstos} pedidos nuevos previstos. ${existentes} ya existían y no se repetirán.`)
  if (!aplicar) console.log('Para guardar el plan, repetí el comando con --aplicar. Los datos DEMO se verán en pedidos y reportes.')
}

main().catch((e: unknown) => {
  // No mostrar errores de conexión que puedan contener credenciales.
  console.error('No se completó la carga. Revisá los requisitos y la conexión. Código:', typeof e === 'object' && e && 'code' in e ? e.code : 'VALIDACION')
  process.exitCode = 1
}).finally(() => db.$disconnect())
