import { productosAdmin } from '@/lib/productos/productos-admin-api'

type Contexto = { params: Promise<{ id: string }> }

export async function PATCH(request: Request, contexto: Contexto) {
  return productosAdmin.cambiarDisponibilidad(request, (await contexto.params).id)
}
