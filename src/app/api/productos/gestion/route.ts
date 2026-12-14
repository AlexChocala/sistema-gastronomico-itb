import { productosAdmin } from '@/lib/productos/productos-admin-api'

// Administración privada de productos.
export async function GET(request: Request) {
  return productosAdmin.listar(request)
}

export async function POST(request: Request) {
  return productosAdmin.crear(request)
}
