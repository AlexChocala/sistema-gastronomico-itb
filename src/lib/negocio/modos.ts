// Modos del sistema según el tamaño del equipo. Es un solo sistema con los mismos roles: el
// modo solo cambia quién cobra, si hace falta PIN y cuántas sucursales y usuarios se usan.
// Sin dependencias de servidor: lo usan también las pantallas. Para leer el modo guardado,
// ver obtenerModo en lib/negocio/modo.ts.

export const MODOS = ['emprendedor', 'chico', 'grande'] as const
export type ModoSistema = (typeof MODOS)[number]

// Un sistema configurado antes de que existieran los modos funciona como equipo grande.
export const MODO_POR_DEFECTO: ModoSistema = 'grande'

// Usuarios activos permitidos, contando al dueño: el emprendedor trabaja solo y el equipo
// chico es el dueño más hasta 4 personas.
export const MAX_USUARIOS_EQUIPO_CHICO = 5

export const INFO_MODOS: Record<ModoSistema, { titulo: string; descripcion: string }> = {
  emprendedor: {
    titulo: 'Emprendedor',
    descripcion: 'Trabajás solo: administrás y cobrás vos, sin PIN. Un solo local.',
  },
  chico: {
    titulo: 'Equipo chico',
    descripcion: 'Vos y hasta 4 personas en un local. Todos cobran con su PIN, vos también.',
  },
  grande: {
    titulo: 'Equipo grande',
    descripcion: 'Varios locales, pantallas y roles. El administrador controla y el personal cobra.',
  },
}

export function esModo(valor: unknown): valor is ModoSistema {
  return typeof valor === 'string' && (MODOS as readonly string[]).includes(valor)
}

export interface ReglasModo {
  // El administrador puede tomar pedidos, cobrar y abrir o cerrar la caja. Los retiros de
  // efectivo los puede registrar en todos los modos.
  adminCobra: boolean
  // El administrador tiene PIN de caja (en emprendedor no hace falta: siempre es él). En
  // equipo grande le sirve solo para retirar efectivo.
  adminUsaPin: boolean
  // Se trabaja con una sola sucursal.
  unaSolaSucursal: boolean
  // Usuarios activos permitidos contando al dueño; null es sin límite.
  maxUsuarios: number | null
}

export function reglasDelModo(modo: ModoSistema): ReglasModo {
  switch (modo) {
    case 'emprendedor':
      return { adminCobra: true, adminUsaPin: false, unaSolaSucursal: true, maxUsuarios: 1 }
    case 'chico':
      return { adminCobra: true, adminUsaPin: true, unaSolaSucursal: true, maxUsuarios: MAX_USUARIOS_EQUIPO_CHICO }
    case 'grande':
      return { adminCobra: false, adminUsaPin: true, unaSolaSucursal: false, maxUsuarios: null }
  }
}
