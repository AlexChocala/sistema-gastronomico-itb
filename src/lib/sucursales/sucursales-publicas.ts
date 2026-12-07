// Lecturas públicas (sin sesión) para el menú digital: sucursales activas y su carta.
// Solo corre en el servidor: usa Prisma. Devuelve únicamente lo que puede ver un cliente.

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { comboDisponible, gruposComboDe, gruposVigentes } from '@/lib/combos/combos-consultas'
import type { GrupoCombo } from '@/lib/combos/combos-reglas'
import { agotadosDelProducto, extraDisponibleEn, sinAgotados } from '@/lib/productos/extras-sucursal'
import { ordenarVariaciones } from '@/lib/productos/variacion-principal'
import { urlImagenPublica } from '@/lib/storage/imagenes'
import { coberturaConfigurada } from './radio-delivery'
import { estaAbierta } from './horario-online'
import { textoHorario } from './horario-bloques'

const camposSucursalPublica = {
  idSucursal: true, nombre: true, slug: true, direccion: true, horario: true, whatsapp: true, linkMaps: true,
  ofreceRetiro: true, ofreceDelivery: true,
  pausaPedidosOnline: true, horarios: { select: { diaSemana: true, abreMin: true, cierraMin: true } },
  latitud: true, longitud: true, _count: { select: { localidadesDelivery: true } },
  localidad: { select: { nombre: true, provincia: { select: { nombre: true } } } },
} satisfies Prisma.SucursalSelect

type FilaSucursalPublica = Prisma.SucursalGetPayload<{ select: typeof camposSucursalPublica }>

// Las zonas y la ubicación no viajan al navegador: solo si el delivery está configurado.
export type SucursalPublica = Omit<FilaSucursalPublica, 'localidad' | '_count' | 'latitud' | 'longitud' | 'pausaPedidosOnline' | 'horarios'> & {
  localidad: string; provincia: string; deliveryConfigurado: boolean
  // Dentro del horario de pedidos online y sin pausa. Se calcula al armar la página.
  aceptaPedidos: boolean
}

export type SucursalPublicaDetalle = SucursalPublica & {
  // Zonas de delivery. Vacía = la sucursal no limitó localidades.
  localidadesDelivery: { idLocalidad: number; nombre: string }[]
}

function aPublica({ localidad, _count, latitud, longitud, pausaPedidosOnline, horarios, ...resto }: FilaSucursalPublica): SucursalPublica {
  return {
    // El horario sale de lo cargado (con los días); el texto viejo escrito a mano ya no se usa.
    ...resto, horario: textoHorario(horarios), localidad: localidad.nombre, provincia: localidad.provincia.nombre,
    aceptaPedidos: estaAbierta({ pausaPedidosOnline, horarios }),
    deliveryConfigurado: coberturaConfigurada({ cantidadZonas: _count.localidadesDelivery, latitud, longitud }),
  }
}

// Sucursal activa por su slug, o null si no existe o está desactivada.
export async function obtenerSucursalPublica(slug: string): Promise<SucursalPublicaDetalle | null> {
  const sucursal = await prisma.sucursal.findFirst({
    where: { slug, activa: true },
    select: {
      ...camposSucursalPublica,
      localidadesDelivery: {
        select: { localidad: { select: { idLocalidad: true, nombre: true } } },
        orderBy: { localidad: { nombre: 'asc' } },
      },
    },
  })
  if (!sucursal) return null
  const { localidadesDelivery, ...resto } = sucursal
  return { ...aPublica(resto), localidadesDelivery: localidadesDelivery.map((zona) => zona.localidad) }
}

// Si el slug es un link viejo de una sucursal activa, devuelve su link actual (para redirigir).
export async function obtenerSlugActual(slugAnterior: string): Promise<string | null> {
  const anterior = await prisma.slugAnterior.findUnique({
    where: { slug: slugAnterior },
    select: { sucursal: { select: { slug: true, activa: true } } },
  })
  return anterior?.sucursal.activa ? anterior.sucursal.slug : null
}

export async function listarSucursalesPublicas(): Promise<SucursalPublica[]> {
  const sucursales = await prisma.sucursal.findMany({
    where: { activa: true },
    select: camposSucursalPublica,
    orderBy: [{ nombre: 'asc' }, { idSucursal: 'asc' }],
  })
  return sucursales.map(aPublica)
}

// Opciones de un producto en la carta. Variación: se elige una (si hay). Extras: opcionales.
export type OpcionMenu = { nombre: string; precioAdicional: number }
export type VariacionMenu = OpcionMenu & { idVariacion: number }
export type ExtraMenu = OpcionMenu & { idExtra: number }

export type ProductoMenu = {
  idProducto: number
  nombre: string
  descripcion: string | null
  // Precio de la variación más barata (o el único, si no tiene variaciones).
  precio: number
  // URL pública de la foto en Supabase Storage; null si no tiene.
  imagenUrl: string | null
  // Solo las disponibles, en el orden de su categoría: LA PRIMERA ES LA PRINCIPAL (la que
  // la tarjeta muestra y el modal deja elegida). Ver lib/productos/variacion-principal.ts.
  variaciones: VariacionMenu[]
  // Solo los extras activos asociados al producto, por nombre.
  extras: ExtraMenu[]
  // Lo define la categoría: si se puede escribir una aclaración para este producto.
  permiteAclaraciones: boolean
  // Partes del combo con lo que hoy se puede elegir; vacío o ausente si no es un combo.
  combo?: GrupoCombo[]
}

export type CategoriaMenu = {
  idCategoria: number
  nombre: string
  productos: ProductoMenu[]
}

// Carta de una sucursal: categorías activas (por orden) con los productos activos que
// esa sucursal tiene disponibles, con sus variaciones y extras. Las categorías sin
// productos no se incluyen. No revisa que la sucursal esté activa: se llama con el id que
// devolvió obtenerSucursalPublica.
export async function obtenerMenuSucursal(idSucursal: number): Promise<CategoriaMenu[]> {
  const productoVisible = {
    activo: true,
    sucursales: { some: { idSucursal, disponible: true } },
  } satisfies Prisma.ProductoWhereInput

  const categorias = await prisma.categoria.findMany({
    where: { activa: true, productos: { some: productoVisible } },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
    select: {
      idCategoria: true,
      nombre: true,
      nombresVariaciones: true,
      permiteAclaraciones: true,
      productos: {
        where: productoVisible,
        orderBy: [{ nombre: 'asc' }, { idProducto: 'asc' }],
        select: {
          idProducto: true, nombre: true, descripcion: true, precio: true, imagenPath: true,
          variaciones: {
            where: { disponible: true },
            orderBy: [{ precioAdicional: 'asc' }, { nombre: 'asc' }],
            select: { idVariacion: true, nombre: true, precioAdicional: true },
          },
          extras: {
            where: { extra: extraDisponibleEn(idSucursal) },
            orderBy: { extra: { nombre: 'asc' } },
            select: { extra: { select: { idExtra: true, nombre: true, precioAdicional: true } } },
          },
          extrasAgotados: agotadosDelProducto(idSucursal),
          gruposCombo: gruposComboDe(idSucursal),
        },
      },
    },
  })
  return categorias.map(({ nombresVariaciones, permiteAclaraciones, ...categoria }) => ({
    ...categoria,
    productos: categoria.productos.map(({ extras, extrasAgotados, variaciones, imagenPath, gruposCombo, ...producto }) => ({
      ...producto,
      permiteAclaraciones,
      imagenUrl: urlImagenPublica(imagenPath),
      variaciones: ordenarVariaciones(variaciones, nombresVariaciones),
      extras: sinAgotados(extras, extrasAgotados).map(({ extra }) => extra),
      combo: gruposVigentes(gruposCombo),
    }))
      // Un combo con una parte sin opciones en esta sucursal no se ofrece.
      .filter((producto) => comboDisponible(producto.combo))
      // Primero los combos; el orden entre ellos y entre los demás se mantiene.
      .sort((a, b) => Number(b.combo.length > 0) - Number(a.combo.length > 0)),
  })).filter((categoria) => categoria.productos.length > 0)
}
