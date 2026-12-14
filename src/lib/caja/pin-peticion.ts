import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'
import { reglasDelModo, type ModoSistema } from '@/lib/negocio/modos'

export function puedeConfigurarPin(rol: string, modo: ModoSistema) {
  return rol === 'empleado' || rol === 'supervisor' || (rol === 'admin' && reglasDelModo(modo).adminUsaPin)
}

export function validarPeticionPin(cuerpo: unknown) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)
    || Object.keys(cuerpo).some(campo => !['accion', 'actual'].includes(campo))) throw new ErrorPedido(400, 'Los datos del PIN no son válidos.')
  const { accion, actual } = cuerpo as Record<string, unknown>
  if (accion !== 'consultar' && accion !== 'generar') throw new ErrorPedido(400, 'Elegí qué querés hacer con tu PIN.')
  if (typeof actual !== 'string' || !actual || Buffer.byteLength(actual, 'utf8') > 72) throw new ErrorPedido(400, 'Ingresá tu contraseña actual (máximo 72 bytes).')
  return { accion, actual }
}
