import type { ReactNode } from 'react'
import { MenuUsuario } from '@/components/layout/MenuUsuario'
import { Campanita } from '@/components/notificaciones/Campanita'
import { SelectorSucursal } from '@/components/sucursal/SucursalActiva'

// Parte del marco fijo del panel, como el sidebar: fondo blanco y pegada arriba al
// desplazar la página. A la izquierda el contexto (sucursal activa, alineada con el
// título de cada página); a la derecha lo del usuario. La campanita (confirmar
// transferencias) es de quien opera Pedidos: el admin la tiene solo cuando también atiende
// (emprendedor y equipo chico). `menu` es el botón hamburguesa, solo visible en celular.
export function BarraSuperior({ nombre, rol, fotoUrl, adminOpera = false, menu }: { nombre: string; rol: string; fotoUrl: string | null; adminOpera?: boolean; menu?: ReactNode }) {
  return (
    <div className="sticky top-0 z-30 flex h-20 items-center justify-between gap-3 bg-surface md:px-6">
      {menu}
      <div className="min-w-0 max-w-60 flex-1">
        <SelectorSucursal />
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        {(rol !== 'admin' || adminOpera) && <Campanita />}
        <MenuUsuario nombre={nombre} rol={rol} fotoUrl={fotoUrl} />
      </div>
    </div>
  )
}
