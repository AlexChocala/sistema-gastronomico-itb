// Líneas que arma el personal antes de mandarlas a la API. Al escribir una aclaración, dos
// líneas pueden quedar iguales ("sin cebolla" en las dos): se juntan, porque la API no
// admite combinaciones repetidas.

import { claveCombinacion } from './pedidos-validacion'
import type { ItemAgregado } from './pedidos-pantallas'

// Si la suma supera el máximo por línea no se recorta: la validación avisa.
export function itemsParaPedido(items: ItemAgregado[]): ItemAgregado[] {
  const porClave = new Map<string, ItemAgregado>()
  for (const item of items) {
    const clave = claveCombinacion(item.idProducto, item.idVariacion ?? null, item.extras ?? [], item.aclaracion, item.combo)
    const previo = porClave.get(clave)
    porClave.set(clave, previo ? { ...previo, cantidad: previo.cantidad + item.cantidad } : item)
  }
  return [...porClave.values()]
}
