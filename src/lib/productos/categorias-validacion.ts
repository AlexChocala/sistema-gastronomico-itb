import { ErrorProducto, idValido, validarNombresVariaciones } from '@/lib/productos/productos-validacion'

export const MAX_NOMBRE_CATEGORIA = 80
export const MAX_DESCRIPCION_CATEGORIA = 1000

export type DatosCategoria = {
  nombre?: string
  descripcion?: string | null
  orden?: number
  activa?: boolean
  // Nombres sugeridos para las variaciones de sus productos (ej: Chica, Mediana, Grande).
  nombresVariaciones?: string[]
  // Si sus productos admiten una aclaración propia. Solo lo define el administrador.
  permiteAclaraciones?: boolean
}

export function validarCategoria(cuerpo: unknown, parcial: boolean): DatosCategoria {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorProducto(400, 'Enviá un objeto JSON con los datos de la categoría.')
  }

  const datos = cuerpo as Record<string, unknown>
  const permitidos = ['nombre', 'descripcion', 'orden', 'nombresVariaciones', 'permiteAclaraciones', ...(parcial ? ['activa'] : [])]
  if (Object.keys(datos).length === 0 || Object.keys(datos).some((campo) => !permitidos.includes(campo))) {
    throw new ErrorProducto(400, 'Enviá al menos un campo válido de la categoría.')
  }

  const salida: DatosCategoria = {}

  if (!parcial || 'nombre' in datos) {
    if (typeof datos.nombre !== 'string' || !datos.nombre.trim() || datos.nombre.trim().length > MAX_NOMBRE_CATEGORIA) {
      throw new ErrorProducto(400, 'El nombre debe tener entre 1 y 80 caracteres.')
    }
    salida.nombre = datos.nombre.trim()
  }

  if ('descripcion' in datos) {
    if (datos.descripcion !== null && (typeof datos.descripcion !== 'string' || datos.descripcion.length > MAX_DESCRIPCION_CATEGORIA)) {
      throw new ErrorProducto(400, 'La descripción debe ser texto de hasta 1000 caracteres o null.')
    }
    salida.descripcion = typeof datos.descripcion === 'string' ? datos.descripcion.trim() || null : null
  }

  if (!parcial || 'orden' in datos) {
    if (!idValido(datos.orden) && datos.orden !== 0) {
      throw new ErrorProducto(400, 'El orden debe ser un número entero desde cero.')
    }
    salida.orden = datos.orden as number
  }

  if ('activa' in datos) {
    if (typeof datos.activa !== 'boolean') {
      throw new ErrorProducto(400, 'Activa debe ser true o false.')
    }
    salida.activa = datos.activa
  }

  if ('permiteAclaraciones' in datos) {
    if (typeof datos.permiteAclaraciones !== 'boolean') {
      throw new ErrorProducto(400, 'Permite aclaraciones debe ser true o false.')
    }
    salida.permiteAclaraciones = datos.permiteAclaraciones
  }

  if ('nombresVariaciones' in datos) {
    salida.nombresVariaciones = validarNombresVariaciones(datos.nombresVariaciones)
  }

  return salida
}
