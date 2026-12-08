// Reglas compartidas por el formulario, la API y el cierre. Un retiro solo mueve efectivo;
// no modifica ventas ni transferencias.
import { reglasDelModo, type ModoSistema } from '@/lib/negocio/modos'
import { ErrorPedido } from '@/lib/pedidos/pedidos-validacion'

export const MAX_MONTO_RETIRO = 100_000_000
export const MAX_MOTIVO_RETIRO = 200
const idValido = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 2147483647
const uuidValido = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)

export function puedeRegistrarRetiro(rol: string, modo: ModoSistema) {
  return rol === 'supervisor' || (rol === 'admin' && reglasDelModo(modo).adminCobra)
}

export function saldoEfectivo(inicial: number, cobrado: number, retirado: number) {
  return Math.round((inicial + cobrado - retirado) * 100) / 100
}

// No eliminar separadores: escribir 1500,50 nunca debe convertirse en 150050.
export function montoRetiroDesdeTexto(valor: string) {
  const texto = valor.trim()
  return /^\d+(?:[.,]\d{1,2})?$/.test(texto) ? Number(texto.replace(',', '.')) : NaN
}

export type DatosRetiro = { idCaja: number; idTurno: number; monto: number; motivo: string; referencia: string; pin?: string }

export function validarRetiro(cuerpo: unknown): DatosRetiro {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) throw new ErrorPedido(400, 'Enviá los datos del retiro.')
  const d = cuerpo as Record<string, unknown>
  if (Object.keys(d).some(k => !['idCaja', 'idTurno', 'monto', 'motivo', 'referencia', 'pin'].includes(k))) throw new ErrorPedido(400, 'El retiro tiene campos que no se reconocen.')
  if (!idValido(d.idCaja) || !idValido(d.idTurno)) throw new ErrorPedido(400, 'Elegí una caja con turno abierto.')
  if (!uuidValido(d.referencia)) throw new ErrorPedido(400, 'Volvé a abrir el formulario del retiro.')
  if (typeof d.monto !== 'number' || !Number.isFinite(d.monto) || d.monto <= 0 || d.monto > MAX_MONTO_RETIRO
    || Math.abs(d.monto * 100 - Math.round(d.monto * 100)) > 0.00001) throw new ErrorPedido(400, 'Ingresá un monto mayor que cero, con hasta dos decimales.')
  if (typeof d.motivo !== 'string') throw new ErrorPedido(400, 'Escribí el motivo del retiro (entre 3 y 200 caracteres).')
  const motivo = d.motivo.trim().replace(/\s+/g, ' ')
  if (motivo.length < 3 || motivo.length > MAX_MOTIVO_RETIRO) throw new ErrorPedido(400, 'Escribí el motivo del retiro (entre 3 y 200 caracteres).')
  if (d.pin !== undefined && (typeof d.pin !== 'string' || (d.pin !== '' && !/^\d{4}$/.test(d.pin)))) throw new ErrorPedido(400, 'El PIN tiene que tener 4 números.')
  return { idCaja: d.idCaja, idTurno: d.idTurno, monto: Math.round(d.monto * 100) / 100, motivo, referencia: d.referencia.toLowerCase(), ...(d.pin === undefined ? {} : { pin: d.pin as string }) }
}
