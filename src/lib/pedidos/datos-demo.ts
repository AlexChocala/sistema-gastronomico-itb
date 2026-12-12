// Plan de demostración: no escribe en la base. El script de prisma lo muestra primero
// y solo lo aplica cuando la persona agrega --aplicar.
export type SucursalDemo = {
  idSucursal: number; nombre: string; activa: boolean; idUsuario: number | null
  productos: { idProducto: number; precio: number; variacion: { idVariacion: number; precioAdicional: number } | null }[]
}

export function planPedidosDemo(sucursales: SucursalDemo[], ahora: Date, cantidad = 10, dias = 7) {
  if (!Number.isInteger(cantidad) || cantidad < 2 || cantidad > 50 || !Number.isInteger(dias) || dias < 1 || dias > 31 || !Number.isFinite(ahora.getTime())) {
    throw new Error('Usá entre 2 y 50 pedidos por sucursal y entre 1 y 31 días.')
  }
  return sucursales.filter(s => s.activa === true).map(sucursal => {
    const productos = sucursal.productos.filter(p => Number.isFinite(p.precio) && p.precio >= 0
      && Number.isFinite(p.variacion?.precioAdicional ?? 0) && (p.variacion?.precioAdicional ?? 0) >= 0
      && p.precio + (p.variacion?.precioAdicional ?? 0) > 0)
    const omitida = !sucursal.idUsuario ? 'Sin personal operativo habilitado' : !productos.length ? 'Sin productos vendibles' : null
    const pedidos = omitida ? [] : Array.from({ length: cantidad }, (_, i) => {
      const producto = productos[i % productos.length]
      const entregado = i < Math.ceil(cantidad / 2)
      // Los no entregados se muestran en la operación de hoy; las ventas se reparten
      // hacia atrás, sin generar fechas futuras.
      const fecha = new Date(ahora.getTime() - (entregado ? (i % dias) * 86400000 + (i % 4 + 1) * 3600000 : (i + 1) * 60000))
      const cantidadItem = i % 3 === 0 ? 2 : 1
      const precioUnitario = Math.round((producto.precio + (producto.variacion?.precioAdicional ?? 0)) * 100) / 100
      return {
        indice: i + 1, fecha, estado: entregado ? 'entregado' : ['recibido', 'en_preparacion', 'listo'][i % 3],
        entregado, producto, cantidad: cantidadItem, precioUnitario, total: Math.round(precioUnitario * cantidadItem * 100) / 100,
      }
    })
    return { sucursal, omitida, pedidos }
  })
}
