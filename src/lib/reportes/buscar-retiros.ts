import type { RetiroReporte } from './tipos'

const normalizar = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es')

export function buscarRetiros(retiros: RetiroReporte[], busqueda: string, idUsuario: number | null = null) {
  const palabras = normalizar(busqueda).trim().split(/\s+/).filter(Boolean)
  return retiros.filter(r => {
    if (idUsuario !== null && r.idUsuario !== idUsuario) return false
    const texto = normalizar([r.responsable, r.motivo, r.caja, r.sucursal, r.fecha, String(r.monto)].join(' '))
    return palabras.every(palabra => texto.includes(palabra))
  })
}
