import {
  leerImportacion, buscarPorNombre, validarCampos, verificarErrores, estadoImportado,
  normalizarNombre, esRegistro, responderErrorImportacion,
} from '@/lib/utils/importar'
import type { PrismaClient, Prisma } from '@prisma/client'
import {
  ErrorProducto, idValido, leerId, leerCuerpo, validarProducto, type VariacionProducto,
} from './productos-validacion'
import type { GrupoDefinido } from '@/lib/combos/combos-reglas'
import { validarCategoria } from './categorias-validacion'
import { aclaracionesPorDefecto } from './sugerencias-categorias'
import { triggerHistorialActivo } from './historial-precios'
import { grupoSinOpcionesEn, productoVendibleEn } from './disponibilidad-productos'
import { validarExtra } from './extras-validacion'
import { esOrdenProductos, ordenDeBase, unidadesVendidas } from './orden-productos'
import { productoParaExtrasEn } from './extras-sucursal'
import { ErrorImagen, subirImagen, quitarImagen, urlImagenPublica } from '@/lib/storage/imagenes'

type Sesion = { user: { idUsuario: number } } | null
const camposProducto = {
  idProducto: true, nombre: true, descripcion: true, precio: true, activo: true, imagenPath: true,
  idCategoria: true, categoria: { select: { idCategoria: true, nombre: true, activa: true } },
  sucursales: {
    where: { disponible: true, sucursal: { activa: true } },
    select: { idSucursal: true, disponible: true, pausadoLocal: true, sucursal: { select: { nombre: true } } },
    orderBy: { idSucursal: 'asc' },
  },
  // Solo los extras activos asignados al producto.
  extras: {
    where: { extra: { activo: true } },
    select: { idExtra: true },
    orderBy: { idExtra: 'asc' },
  },
  // Las vigentes, de la más barata a la más cara (igual que en la carta).
  variaciones: {
    where: { disponible: true },
    select: { idVariacion: true, nombre: true, precioAdicional: true },
    orderBy: [{ precioAdicional: 'asc' }, { nombre: 'asc' }],
  },
  // Las partes tal como se cargaron (para editarlas), sin filtrar por disponibilidad.
  gruposCombo: {
    orderBy: [{ orden: 'asc' }, { idGrupo: 'asc' }],
    select: {
      nombre: true, cantidad: true, permiteCombinar: true, sinRecargo: true, idCategoria: true,
      opciones: {
        orderBy: { idOpcion: 'asc' },
        select: { idProducto: true, idVariacion: true, recargo: true, predeterminada: true },
      },
    },
  },
} satisfies Prisma.ProductoSelect

// Guarda las partes del combo reemplazando las anteriores (el historial de pedidos no las
// referencia). Las opciones tienen que ser productos activos que no sean combos.
async function guardarCombo(tx: Prisma.TransactionClient, idProducto: number, grupos: GrupoDefinido[]) {
  if (grupos.length > 0) {
    const usadoEn = await tx.comboOpcion.count({ where: { idProducto } })
    if (usadoEn > 0) {
      throw new ErrorProducto(409, 'Este producto es una opción de otro combo, así que no puede ser un combo.')
    }
    const ids = [...new Set(grupos.flatMap((grupo) => grupo.opciones.map((opcion) => opcion.idProducto)))]
    if (ids.includes(idProducto)) throw new ErrorProducto(400, 'Un combo no puede incluirse a sí mismo.')
    const productos = await tx.producto.findMany({
      where: { idProducto: { in: ids }, activo: true },
      select: {
        idProducto: true, nombre: true,
        variaciones: { where: { disponible: true }, select: { idVariacion: true } },
        _count: { select: { gruposCombo: true } },
      },
    })
    const porId = new Map(productos.map((producto) => [producto.idProducto, producto]))
    for (const grupo of grupos) {
      if (grupo.idCategoria) {
        const cuantos = await tx.producto.count({
          where: { idCategoria: grupo.idCategoria, activo: true, gruposCombo: { none: {} }, idProducto: { not: idProducto }, categoria: { activa: true } },
        })
        if (cuantos === 0) throw new ErrorProducto(400, `La categoría de "${grupo.nombre}" no tiene productos para elegir.`)
      }
      for (const opcion of grupo.opciones) {
        const producto = porId.get(opcion.idProducto)
        if (!producto) throw new ErrorProducto(400, `Hay una opción en "${grupo.nombre}" que ya no está activa.`)
        if (producto._count.gruposCombo > 0) {
          throw new ErrorProducto(400, `"${producto.nombre}" es un combo: no puede ir dentro de otro.`)
        }
        const tamanoValido = opcion.idVariacion === null
          ? producto.variaciones.length === 0
          : producto.variaciones.some((variacion) => variacion.idVariacion === opcion.idVariacion)
        if (!tamanoValido) throw new ErrorProducto(400, `Elegí el tamaño de "${producto.nombre}" en "${grupo.nombre}".`)
      }
    }
  }
  await tx.comboGrupo.deleteMany({ where: { idCombo: idProducto } })
  for (const [orden, grupo] of grupos.entries()) {
    await tx.comboGrupo.create({
      data: {
        idCombo: idProducto, nombre: grupo.nombre, cantidad: grupo.cantidad, permiteCombinar: grupo.permiteCombinar ?? false, sinRecargo: grupo.sinRecargo ?? false, orden,
        idCategoria: grupo.idCategoria ?? null,
        opciones: { create: grupo.opciones },
      },
    })
  }
}

// La pantalla muestra la foto con su URL pública; en la base solo se guarda la ruta.
function conImagenUrl<T extends { imagenPath: string | null }>(producto: T) {
  return { ...producto, imagenUrl: urlImagenPublica(producto.imagenPath) }
}

const camposCategoria = {
  idCategoria: true, nombre: true, descripcion: true, orden: true, activa: true, nombresVariaciones: true,
  permiteAclaraciones: true,
  _count: { select: { productos: true, extras: true } },
} satisfies Prisma.CategoriaSelect

const camposExtra = {
  idExtra: true, idCategoria: true, nombre: true, precioAdicional: true, activo: true,
  // Solo los productos activos que lo tienen habilitado.
  productos: {
    where: { producto: { activo: true } },
    select: { idProducto: true },
    orderBy: { idProducto: 'asc' },
  },
} satisfies Prisma.ExtraSelect

const soloAdmin = ['admin']
const lectoresCatalogo = ['admin', 'supervisor']

function camposProductoEn(idSucursal: number | null) {
  return {
    ...camposProducto,
    _count: idSucursal === null ? false : { select: { gruposCombo: { where: grupoSinOpcionesEn(idSucursal) } } },
    sucursales: {
      ...camposProducto.sucursales,
      where: { ...camposProducto.sucursales.where, ...(idSucursal === null ? {} : { idSucursal }) },
    },
  } satisfies Prisma.ProductoSelect
}

function presentarProducto<T extends {
  imagenPath: string | null; activo: boolean; categoria: { activa: boolean }
  sucursales: { disponible: boolean; pausadoLocal: boolean }[]
  _count?: { gruposCombo: number }
}>(producto: T, idSucursal: number | null) {
  const { _count, ...datos } = producto
  return {
    ...conImagenUrl(datos),
    ...(idSucursal === null ? {} : {
      disponibleEnSucursal: producto.activo && producto.categoria.activa
        && producto.sucursales.some(asignacion => asignacion.disponible && !asignacion.pausadoLocal)
        && _count?.gruposCombo === 0,
    }),
  }
}

async function exigirAsignacion(db: Prisma.TransactionClient, idProducto: number, idSucursal: number | null) {
  if (idSucursal === null) return
  const asignacion = await db.sucursalProducto.findUnique({
    where: { idSucursal_idProducto: { idSucursal, idProducto } }, select: { disponible: true },
  })
  if (!asignacion?.disponible) throw new ErrorProducto(404, 'Producto no encontrado en tu sucursal.')
}

function responder(datos: unknown, estado = 200) {
  return Response.json(datos, { status: estado, headers: { 'Cache-Control': 'no-store' } })
}

function responderError(error: unknown) {
  if (error instanceof ErrorProducto || error instanceof ErrorImagen) return responder({ error: error.message }, error.estado)
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
  if (codigo === 'P2025') return responder({ error: 'No se encontró el registro solicitado.' }, 404)
  if (codigo === 'P2002') return responder({ error: 'Ya existe una categoría con ese nombre.' }, 409)
  if (codigo === 'P2003' || codigo === 'P2034') {
    return responder({ error: 'Los datos cambiaron durante la operación. Actualizá e intentá nuevamente.' }, 409)
  }
  return responder({ error: 'No se pudo completar la operación. Intentá nuevamente más tarde.' }, 500)
}

async function categoriaActiva(tx: Prisma.TransactionClient, idCategoria: number) {
  const categoria = await tx.categoria.findUnique({ where: { idCategoria }, select: { activa: true } })
  if (!categoria?.activa) throw new ErrorProducto(400, 'La categoría debe existir y estar activa.')
}

async function sucursalesActivas(tx: Prisma.TransactionClient, idSucursales: number[]) {
  const cantidad = await tx.sucursal.count({
    where: { idSucursal: { in: idSucursales }, activa: true },
  })
  if (cantidad !== idSucursales.length) {
    throw new ErrorProducto(400, 'Todas las sucursales elegidas deben existir y estar activas.')
  }
}

async function nombreDisponible(
  tx: Prisma.TransactionClient,
  nombre: string,
  idCategoria: number,
  idProductoActual?: number,
) {
  // El mismo nombre puede utilizarse en otra categoría, pero no repetirse dentro de esta.
  const existente = await tx.producto.findFirst({
    where: {
      nombre: { equals: nombre, mode: 'insensitive' },
      idCategoria,
      ...(idProductoActual === undefined ? {} : { idProducto: { not: idProductoActual } }),
    },
    select: { idProducto: true },
  })
  if (existente) {
    throw new ErrorProducto(409, 'Ya existe un producto con ese nombre en la categoría seleccionada.')
  }
}

async function extrasDeCategoria(tx: Prisma.TransactionClient, idExtras: number[], idCategoria: number) {
  if (idExtras.length === 0) return
  const cantidad = await tx.extra.count({
    where: { idExtra: { in: idExtras }, idCategoria, activo: true },
  })
  if (cantidad !== idExtras.length) {
    throw new ErrorProducto(400, 'Los extras elegidos deben estar activos y ser de la categoría del producto.')
  }
}

async function productosDeCategoria(tx: Prisma.TransactionClient, idProductos: number[], idCategoria: number) {
  if (idProductos.length === 0) return
  const cantidad = await tx.producto.count({
    where: { idProducto: { in: idProductos }, idCategoria, activo: true },
  })
  if (cantidad !== idProductos.length) {
    throw new ErrorProducto(400, 'Los productos elegidos deben estar activos y ser de la categoría del extra.')
  }
}

async function nombreExtraDisponible(
  tx: Prisma.TransactionClient,
  nombre: string,
  idCategoria: number,
  idExtraActual?: number,
) {
  // En la base el nombre no es único, así que se valida acá (sin distinguir mayúsculas).
  const existente = await tx.extra.findFirst({
    where: {
      nombre: { equals: nombre, mode: 'insensitive' },
      idCategoria,
      ...(idExtraActual === undefined ? {} : { idExtra: { not: idExtraActual } }),
    },
    select: { idExtra: true },
  })
  if (existente) throw new ErrorProducto(409, 'Ya existe un extra con ese nombre en esta categoría.')
}

// Deja las variaciones del producto iguales a la lista recibida:
// - con idVariacion: se edita (tiene que ser de este producto);
// - sin id: se crea, o se reactiva una oculta con el mismo nombre;
// - las que no vienen: se borran, salvo que ya estén en algún pedido (la base no deja
//   borrarlas y el historial las necesita): esas solo se ocultan (disponible = false).
async function sincronizarVariaciones(
  tx: Prisma.TransactionClient,
  idProducto: number,
  variaciones: VariacionProducto[],
) {
  const actuales = await tx.variacion.findMany({
    where: { idProducto },
    select: { idVariacion: true, nombre: true, disponible: true, _count: { select: { detallesPedido: true, opcionesCombo: true, componentesPedido: true } } },
  })
  const porId = new Map(actuales.map((actual) => [actual.idVariacion, actual]))
  const conservadas = new Set<number>()

  for (const { idVariacion, nombre, precioAdicional } of variaciones) {
    if (idVariacion !== undefined && !porId.has(idVariacion)) {
      throw new ErrorProducto(400, 'Hay una variación que no es de este producto.')
    }
    const oculta = idVariacion === undefined
      ? actuales.find((actual) => !actual.disponible && actual.nombre.toLowerCase() === nombre.toLowerCase())
      : undefined
    const id = idVariacion ?? oculta?.idVariacion
    if (id === undefined) {
      await tx.variacion.create({ data: { idProducto, nombre, precioAdicional, disponible: true } })
    } else {
      conservadas.add(id)
      await tx.variacion.update({ where: { idVariacion: id }, data: { nombre, precioAdicional, disponible: true } })
    }
  }

  const sobrantes = actuales.filter((actual) => !conservadas.has(actual.idVariacion) && actual.disponible)
  // En uso: ya se vendió, sola o dentro de un combo, o un combo la ofrece.
  const enUso = ({ _count }: (typeof actuales)[number]) =>
    _count.detallesPedido > 0 || (_count.opcionesCombo ?? 0) > 0 || (_count.componentesPedido ?? 0) > 0
  const usadas = sobrantes.filter(enUso).map((actual) => actual.idVariacion)
  const libres = sobrantes.filter((actual) => !enUso(actual)).map((actual) => actual.idVariacion)
  if (usadas.length > 0) {
    await tx.variacion.updateMany({ where: { idVariacion: { in: usadas } }, data: { disponible: false } })
  }
  if (libres.length > 0) await tx.variacion.deleteMany({ where: { idVariacion: { in: libres } } })
}

export function crearControladorProductos(db: PrismaClient, leerSesion: () => Promise<Sesion>) {
  async function proteger(
    request: Request,
    escritura: boolean,
    accion: (rol: string, idSucursal: number | null) => Promise<Response>,
    roles: string[] = escritura ? soloAdmin : lectoresCatalogo,
  ) {
    try {
      // La sesión identifica al usuario; los permisos se vuelven a leer de la base.
      const sesion = await leerSesion()
      if (!sesion || !idValido(sesion.user?.idUsuario)) {
        throw new ErrorProducto(401, 'Iniciá sesión para administrar productos.')
      }
      const usuario = await db.usuario.findUnique({
        where: { idUsuario: sesion.user.idUsuario },
        select: {
          activo: true, debeCambiarContrasena: true, rol: { select: { nombre: true } },
          idSucursal: true, sucursal: { select: { activa: true } },
        },
      })
      if (!usuario?.activo || !roles.includes(usuario.rol.nombre)) {
        throw new ErrorProducto(403, 'No tenés permiso para realizar esta acción.')
      }
      if (usuario.debeCambiarContrasena) {
        throw new ErrorProducto(403, 'Primero tenés que cambiar tu contraseña.')
      }
      if (escritura) {
        const origen = request.headers.get('origin')
        if ((origen && origen !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
          throw new ErrorProducto(403, 'La solicitud debe realizarse desde esta aplicación.')
        }
      }
      const esSupervisor = usuario.rol.nombre === 'supervisor'
      if (esSupervisor && (!idValido(usuario.idSucursal) || !usuario.sucursal?.activa)) {
        throw new ErrorProducto(403, 'Tu usuario debe tener una sucursal activa asignada.')
      }
      return await accion(usuario.rol.nombre, esSupervisor ? usuario.idSucursal : null)
    } catch (error) {
      return responderError(error)
    }
  }

  async function gestionarImagen(request: Request, id: string, borrar: boolean) {
    const idProducto = leerId(id)
    const actual = await db.producto.findUnique({ where: { idProducto }, select: { imagenPath: true } })
    if (!actual) throw new ErrorProducto(404, 'No se encontró el producto solicitado.')
    const guardar = async (esperada: string | null, nueva: string | null) => {
      const resultado = await db.producto.updateMany({
        where: { idProducto, imagenPath: esperada }, data: { imagenPath: nueva },
      })
      return resultado.count === 1
    }
    if (borrar) await quitarImagen('productos', actual.imagenPath, guardar)
    else await subirImagen(request, 'productos', idProducto, actual.imagenPath, guardar)
    const producto = await db.producto.findUniqueOrThrow({ where: { idProducto }, select: camposProducto })
    return responder({
      mensaje: borrar ? 'Imagen del producto eliminada.' : 'Imagen del producto guardada.',
      imagen: { ruta: producto.imagenPath, url: urlImagenPublica(producto.imagenPath) },
      producto,
    })
  }

  return {
    subirImagen: (request: Request, id: string) => proteger(request, true, () => gestionarImagen(request, id, false)),

    quitarImagen: (request: Request, id: string) => proteger(request, true, () => gestionarImagen(request, id, true)),

    importar: (request: Request) => proteger(request, true, async () => {
      try {
        const archivo = await leerImportacion(request, 'productos')
        const creados = await db.$transaction(async (tx) => {
          const errores = [...archivo.errores]
          const [categorias, sucursales] = await Promise.all([
            tx.categoria.findMany({ select: { idCategoria: true, nombre: true, activa: true } }),
            tx.sucursal.findMany({ select: { idSucursal: true, nombre: true, activa: true } }),
          ])
          const nombresArchivo = new Set<string>()
          const productos = archivo.filas.map(({ fila, formato, datos }) => {
            const categoria = buscarPorNombre(datos.categoria, categorias, fila, 'Categoría', errores)
            if (categoria && !categoria.activa) errores.push({ fila, campo: 'Categoría', mensaje: 'La categoría debe estar activa.' })
            const asignaciones: { idSucursal: number; disponible: boolean }[] = []
            let lista: unknown = datos.sucursales
            if (formato === 'csv' && typeof lista === 'string') {
              const texto = lista
              lista = (sucursales.some((s) => normalizarNombre(s.nombre) === normalizarNombre(texto))
                ? [texto] : texto.split(',')).filter((nombre) => nombre.trim()).map((nombre) => ({ nombre, disponible: true }))
            }
            if (!Array.isArray(lista)) {
              errores.push({ fila, campo: 'Sucursales', mensaje: 'Las sucursales deben ser una lista con nombre y disponibilidad.' })
            } else {
              for (const valor of lista) {
                if (!esRegistro(valor)) {
                  errores.push({ fila, campo: 'Sucursales', mensaje: 'Cada sucursal debe tener nombre y disponibilidad.' })
                  continue
                }
                const sucursal = buscarPorNombre(valor.nombre, sucursales, fila, 'Sucursales', errores)
                if (sucursal && !sucursal.activa) errores.push({ fila, campo: 'Sucursales', mensaje: `La sucursal ${sucursal.nombre} debe estar activa.` })
                if (typeof valor.disponible !== 'boolean') errores.push({ fila, campo: 'Sucursales', mensaje: 'La disponibilidad debe ser true o false.' })
                if (sucursal) asignaciones.push({ idSucursal: sucursal.idSucursal, disponible: valor.disponible === true })
              }
            }
            const precio = formato === 'csv' && typeof datos.precio === 'string'
              ? (/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(datos.precio.trim()) ? Number(datos.precio) : NaN)
              : datos.precio
            const validado = validarCampos({
              nombre: datos.nombre, descripcion: datos.descripcion ?? null, precio,
              ...(categoria ? { idCategoria: categoria.idCategoria } : {}),
              idSucursales: asignaciones.map((s) => s.idSucursal), idExtras: [],
              activo: estadoImportado(datos.activo, formato),
            }, validarProducto, {
              nombre: 'Nombre', descripcion: 'Descripción', precio: 'Precio', idCategoria: 'Categoría',
              idSucursales: 'Sucursales', activo: 'Estado',
            }, fila, errores)
            if (validado.nombre && categoria) {
              const clave = JSON.stringify([categoria.idCategoria, normalizarNombre(validado.nombre)])
              if (nombresArchivo.has(clave)) errores.push({ fila, campo: 'Nombre', mensaje: 'El nombre y la categoría se repiten dentro del archivo.' })
              nombresArchivo.add(clave)
            }
            return { fila, datos: validado, asignaciones }
          })
          const candidatos = productos.filter((p) => p.datos.nombre && p.datos.idCategoria)
          const existentes = candidatos.length ? await tx.producto.findMany({
            where: { OR: candidatos.map(({ datos }) => ({ nombre: { equals: datos.nombre!, mode: 'insensitive' as const }, idCategoria: datos.idCategoria! })) },
            select: { nombre: true, idCategoria: true },
          }) : []
          const nombresExistentes = new Set(existentes.map((p) => JSON.stringify([p.idCategoria, normalizarNombre(p.nombre)])))
          for (const { fila, datos } of candidatos) {
            if (nombresExistentes.has(JSON.stringify([datos.idCategoria, normalizarNombre(datos.nombre!)]))) {
              errores.push({ fila, campo: 'Nombre', mensaje: 'Ya existe un producto con ese nombre y categoría.' })
            }
          }
          verificarErrores(errores)
          // Ninguna escritura empieza hasta validar el archivo completo.
          for (const { datos, asignaciones } of productos) {
            const { activo, ...alta } = datos
            const validado = validarProducto(alta, false)
            await tx.producto.create({
              data: {
                nombre: validado.nombre!, descripcion: validado.descripcion ?? null,
                precio: validado.precio!, idCategoria: validado.idCategoria!, activo,
                historialPrecios: { create: { precioAnterior: null, precioNuevo: validado.precio! } },
                sucursales: { create: asignaciones },
              },
              select: { idProducto: true },
            })
          }
          return productos.length
        }, { isolationLevel: 'Serializable', timeout: 60000 })
        return responder({ creados }, 201)
      } catch (error) {
        return responderErrorImportacion(error)
      }
    }, ['admin']),


    listar: (request: Request) => proteger(request, false, async (_rol, idSucursalAsignada) => {
      const parametros = new URL(request.url).searchParams
      const parametrosPermitidos = ['pagina', 'limite', 'estado', 'busqueda', 'idCategoria', 'idSucursal', 'orden']
      if ([...parametros.keys()].some((clave) => !parametrosPermitidos.includes(clave) || parametros.getAll(clave).length > 1)) {
        throw new ErrorProducto(400, 'Los parámetros de listado no son válidos.')
      }
      const pagina = leerId(parametros.get('pagina') ?? '1')
      const limite = leerId(parametros.get('limite') ?? '20')
      const estado = parametros.get('estado') ?? 'todos'
      const busqueda = (parametros.get('busqueda') ?? '').trim()
      const valorCategoria = parametros.get('idCategoria')
      const idCategoria = valorCategoria ? leerId(valorCategoria) : null
      const valorSucursal = parametros.get('idSucursal')
      const idSucursalSolicitada = valorSucursal ? leerId(valorSucursal) : null
      if (idSucursalAsignada !== null && idSucursalSolicitada !== null && idSucursalSolicitada !== idSucursalAsignada) {
        throw new ErrorProducto(403, 'Solo podés consultar los productos de tu sucursal.')
      }
      const idSucursal = idSucursalAsignada ?? idSucursalSolicitada
      if (limite > 100 || !['todos', 'activos', 'inactivos'].includes(estado) || (pagina - 1) * limite > 2147483647) {
        throw new ErrorProducto(400, 'Usá un límite de hasta 100 y estado todos, activos o inactivos.')
      }
      const orden = parametros.get('orden') ?? 'carta'
      if (!esOrdenProductos(orden)) {
        throw new ErrorProducto(400, 'El orden elegido no es válido.')
      }
      if (busqueda.length > 120) {
        throw new ErrorProducto(400, 'La búsqueda puede tener hasta 120 caracteres.')
      }
      // Los mismos filtros se usan para obtener la página y calcular el total real.
      const where: Prisma.ProductoWhereInput = {
        ...(estado === 'todos' ? {} : idSucursalAsignada === null
          ? { activo: estado === 'activos' }
          : { AND: [estado === 'activos'
            ? productoVendibleEn(idSucursalAsignada)
            : { NOT: productoVendibleEn(idSucursalAsignada) }] }),
        ...(idCategoria === null ? {} : { idCategoria }),
        // La pausa local no quita la asignación: el supervisor debe poder volver a habilitarlo.
        ...(idSucursal === null ? {} : { sucursales: { some: { idSucursal, disponible: true } } }),
        ...(busqueda ? {
          OR: [
            { nombre: { contains: busqueda, mode: 'insensitive' } },
            { descripcion: { contains: busqueda, mode: 'insensitive' } },
          ],
        } : {}),
      }
      // Las ventas no se pueden usar en el orderBy de la base: se ordenan los ID y se pide la página.
      async function paginaDeMasVendidos(tx: Prisma.TransactionClient) {
        const vendidas = await unidadesVendidas(tx, idSucursal)
        const todos = await tx.producto.findMany({ where, select: { idProducto: true }, orderBy: ordenDeBase('vendidos') })
        const ids = todos.map(({ idProducto }) => idProducto)
          .sort((a, b) => (vendidas.get(b) ?? 0) - (vendidas.get(a) ?? 0))
          .slice((pagina - 1) * limite, pagina * limite)
        const productos = await tx.producto.findMany({ where: { idProducto: { in: ids } }, select: camposProductoEn(idSucursalAsignada) })
        return productos.sort((a, b) => ids.indexOf(a.idProducto) - ids.indexOf(b.idProducto))
      }
      const resultado = await db.$transaction(async (tx) => ({
        productos: orden === 'vendidos'
          ? await paginaDeMasVendidos(tx)
          : await tx.producto.findMany({
            where, select: camposProductoEn(idSucursalAsignada), orderBy: ordenDeBase(orden),
            skip: (pagina - 1) * limite, take: limite,
          }),
        // El formulario necesita también categorías que todavía no tienen productos.
        categorias: await tx.categoria.findMany({
          where: {
            activa: true,
            ...(idSucursalAsignada === null ? {} : {
              productos: { some: { sucursales: { some: { idSucursal: idSucursalAsignada, disponible: true } } } },
            }),
          },
          // nombresVariaciones: lo que el formulario ofrece para tildar en cada producto.
          select: { idCategoria: true, nombre: true, nombresVariaciones: true },
          orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
        }),
        sucursales: await tx.sucursal.findMany({
          where: { activa: true, ...(idSucursalAsignada === null ? {} : { idSucursal: idSucursalAsignada }) },
          select: { idSucursal: true, nombre: true },
          orderBy: [{ nombre: 'asc' }, { idSucursal: 'asc' }],
        }),
        // El formulario muestra los extras de la categoría elegida.
        extras: idSucursalAsignada !== null ? [] : await tx.extra.findMany({
          where: { activo: true },
          select: { idExtra: true, idCategoria: true, nombre: true, precioAdicional: true },
          orderBy: [{ nombre: 'asc' }, { idExtra: 'asc' }],
        }),
        total: await tx.producto.count({ where }),
        // Lo que se puede poner dentro de un combo: productos activos que no sean combos.
        productosParaCombo: idSucursalAsignada !== null ? [] : await tx.producto.findMany({
          where: { activo: true, gruposCombo: { none: {} } },
          select: {
            idProducto: true, nombre: true, precio: true, categoria: { select: { idCategoria: true, nombre: true } },
            variaciones: {
              where: { disponible: true },
              select: { idVariacion: true, nombre: true, precioAdicional: true },
              orderBy: [{ precioAdicional: 'asc' }, { nombre: 'asc' }],
            },
          },
          orderBy: [{ categoria: { orden: 'asc' } }, { nombre: 'asc' }],
        }),
      }), { isolationLevel: 'RepeatableRead' })
      return responder({ ...resultado, productos: resultado.productos.map(producto => presentarProducto(producto, idSucursalAsignada)), pagina, limite })
    }),

    obtener: (request: Request, id: string) => proteger(request, false, async (_rol, idSucursal) => {
      const idProducto = leerId(id)
      await exigirAsignacion(db, idProducto, idSucursal)
      const producto = await db.producto.findUnique({ where: { idProducto }, select: camposProductoEn(idSucursal) })
      if (!producto) throw new ErrorProducto(404, 'Producto no encontrado.')
      return responder({ producto: presentarProducto(producto, idSucursal) })
    }),

    historialPrecios: (request: Request, id: string) => proteger(request, false, async (_rol, idSucursal) => {
      const idProducto = leerId(id)
      const parametros = new URL(request.url).searchParams
      if ([...parametros.keys()].some(k => k !== 'pagina' && k !== 'variacion')
        || parametros.getAll('pagina').length > 1 || parametros.getAll('variacion').length > 1) {
        throw new ErrorProducto(400, 'Los parámetros del historial no son válidos.')
      }
      const textoPagina = parametros.get('pagina') ?? '1'
      const paginaSolicitada = Number(textoPagina)
      if (!/^[1-9]\d*$/.test(textoPagina) || !Number.isSafeInteger(paginaSolicitada)) {
        throw new ErrorProducto(400, 'La página debe ser un número entero positivo.')
      }
      const textoVariacion = parametros.get('variacion')
      const idVariacion = textoVariacion === null ? null : Number(textoVariacion)
      if (textoVariacion !== null && (!/^[1-9]\d*$/.test(textoVariacion) || !Number.isSafeInteger(idVariacion))) {
        throw new ErrorProducto(400, 'La variación seleccionada no es válida.')
      }
      const resultado = await db.$transaction(async tx => {
        await exigirAsignacion(tx, idProducto, idSucursal)
        const producto = await tx.producto.findUnique({
          where: { idProducto },
          select: {
            idProducto: true, nombre: true, precio: true, activo: true,
            variaciones: {
              select: { idVariacion: true, nombre: true, disponible: true, precioAdicional: true },
              orderBy: [{ precioAdicional: 'asc' }, { nombre: 'asc' }],
            },
          },
        })
        if (!producto) throw new ErrorProducto(404, 'Producto no encontrado.')
        const variacion = idVariacion === null ? null : producto.variaciones.find(item => item.idVariacion === idVariacion)
        if (idVariacion !== null && !variacion) throw new ErrorProducto(404, 'La variación no pertenece a este producto.')
        const porPagina = 30
        const where = idVariacion === null ? { idProducto } : { idVariacion }
        const totalRegistros = idVariacion === null
          ? await tx.historialPrecioProducto.count({ where })
          : await tx.historialPrecioVariacion.count({ where })
        const totalPaginas = Math.max(1, Math.ceil(totalRegistros / porPagina))
        const pagina = Math.min(paginaSolicitada, totalPaginas)
        const registros = idVariacion === null
          ? await tx.historialPrecioProducto.findMany({
            where, select: { idHistorial: true, precioAnterior: true, precioNuevo: true, fechaCambio: true },
            orderBy: [{ fechaCambio: 'desc' }, { idHistorial: 'desc' }], take: porPagina, skip: (pagina - 1) * porPagina,
          })
          : await tx.historialPrecioVariacion.findMany({
            where, select: { idHistorial: true, precioAnterior: true, precioNuevo: true, fechaCambio: true },
            orderBy: [{ fechaCambio: 'desc' }, { idHistorial: 'desc' }], take: porPagina, skip: (pagina - 1) * porPagina,
          })
        const { variaciones, ...productoSinVariaciones } = producto
        return {
          producto: productoSinVariaciones,
          variaciones: variaciones.map(item => ({
            idVariacion: item.idVariacion, nombre: item.nombre, disponible: item.disponible,
            precio: producto.precio + item.precioAdicional,
          })),
          historial: idVariacion === null
            ? { tipo: 'base' as const, idVariacion: null, nombre: 'Precio base', precioActual: producto.precio }
            : { tipo: 'variacion' as const, idVariacion, nombre: variacion!.nombre, precioActual: producto.precio + variacion!.precioAdicional },
          registros: registros.map(r => ({ ...r, fechaCambio: r.fechaCambio.toISOString() })),
          pagina, porPagina, totalRegistros, totalPaginas,
        }
      }, { isolationLevel: 'RepeatableRead' })
      return responder(resultado)
    }),

    crear: (request: Request) => proteger(request, true, async () => {
      const datos = validarProducto(await leerCuerpo(request), false)
      const producto = await db.$transaction(async (tx) => {
        await categoriaActiva(tx, datos.idCategoria!)
        await sucursalesActivas(tx, datos.idSucursales!)
        await extrasDeCategoria(tx, datos.idExtras!, datos.idCategoria!)
        await nombreDisponible(tx, datos.nombre!, datos.idCategoria!)
        const creado = await tx.producto.create({
          data: {
            nombre: datos.nombre!, descripcion: datos.descripcion ?? null,
            precio: datos.precio!, idCategoria: datos.idCategoria!,
            historialPrecios: { create: { precioAnterior: null, precioNuevo: datos.precio! } },
            sucursales: {
              create: datos.idSucursales!.map((idSucursal) => ({ idSucursal, disponible: true })),
            },
            extras: {
              create: datos.idExtras!.map((idExtra) => ({ idExtra })),
            },
            // En un producto nuevo no hay variaciones previas: se ignora cualquier id.
            variaciones: {
              create: (datos.variaciones ?? []).map(({ nombre, precioAdicional }) => ({ nombre, precioAdicional })),
            },
          },
          select: camposProducto,
        })
        if (!datos.combo?.length) return creado
        await guardarCombo(tx, creado.idProducto, datos.combo)
        return tx.producto.findUniqueOrThrow({ where: { idProducto: creado.idProducto }, select: camposProducto })
      }, { isolationLevel: 'Serializable', timeout: 15000 })
      return responder({ producto }, 201)
    }),

    editar: (request: Request, id: string) => proteger(request, true, async () => {
      const idProducto = leerId(id)
      const datos = validarProducto(await leerCuerpo(request), true)
      const producto = await db.$transaction(async (tx) => {
        const actual = await tx.producto.findUnique({ where: { idProducto } })
        if (!actual) throw new ErrorProducto(404, 'Producto no encontrado.')
        const idCategoriaFinal = datos.idCategoria ?? actual.idCategoria
        if (datos.idCategoria !== undefined || datos.activo === true) {
          await categoriaActiva(tx, idCategoriaFinal)
        }
        if (datos.idSucursales !== undefined) {
          await sucursalesActivas(tx, datos.idSucursales)
        }
        if (datos.idExtras !== undefined) {
          await extrasDeCategoria(tx, datos.idExtras, idCategoriaFinal)
        }
        await nombreDisponible(tx, datos.nombre ?? actual.nombre, idCategoriaFinal, idProducto)
        const { idSucursales, idExtras, variaciones, combo, ...cambiosProducto } = datos
        // El trigger activo ya inserta el cambio. No duplicar ese registro desde Prisma.
        // En bases sin el trigger se mantiene el historial manual, dentro de la transacción.
        const cambiaPrecio = datos.precio !== undefined && datos.precio !== actual.precio
        const historialAutomatico = cambiaPrecio && await triggerHistorialActivo(tx)
        await tx.producto.update({
          where: { idProducto },
          data: {
            ...cambiosProducto,
            ...(datos.precio !== undefined && datos.precio !== actual.precio && !historialAutomatico ? {
              historialPrecios: { create: { precioAnterior: actual.precio, precioNuevo: datos.precio } },
            } : {}),
          },
        })
        if (idSucursales !== undefined) {
          // Conservamos las relaciones existentes y cambiamos su disponibilidad.
          await tx.sucursalProducto.updateMany({
            where: { idProducto, idSucursal: { notIn: idSucursales } },
            data: { disponible: false },
          })
          await Promise.all(idSucursales.map((idSucursal) => tx.sucursalProducto.upsert({
            where: { idSucursal_idProducto: { idSucursal, idProducto } },
            update: { disponible: true },
            create: { idSucursal, idProducto, disponible: true },
          })))
        }
        // Si cambió de categoría, se le quitan los extras de la categoría anterior.
        if (idCategoriaFinal !== actual.idCategoria) {
          await tx.productoExtra.deleteMany({
            where: { idProducto, extra: { idCategoria: { not: idCategoriaFinal } } },
          })
        }
        if (idExtras !== undefined) {
          // Reemplaza solo los extras activos; los inactivos no se tocan.
          await tx.productoExtra.deleteMany({ where: { idProducto, extra: { activo: true } } })
          if (idExtras.length > 0) {
            await tx.productoExtra.createMany({ data: idExtras.map((idExtra) => ({ idProducto, idExtra })) })
          }
        }
        if (variaciones !== undefined) await sincronizarVariaciones(tx, idProducto, variaciones)
        if (combo !== undefined) await guardarCombo(tx, idProducto, combo)
        return tx.producto.findUniqueOrThrow({ where: { idProducto }, select: camposProducto })
      }, { isolationLevel: 'Serializable', timeout: 15000 })
      return responder({ producto })
    }),

    desactivar: (request: Request, id: string) => proteger(request, true, async () => {
      // No borramos el registro: sigue disponible para el historial de pedidos.
      const producto = await db.producto.update({
        where: { idProducto: leerId(id) }, data: { activo: false }, select: camposProducto,
      })
      return responder({ mensaje: 'Producto desactivado.', producto })
    }),

    cambiarDisponibilidad: (request: Request, id: string) => proteger(request, true, async (rol, idSucursalAsignada) => {
      const idProducto = leerId(id)
      const cuerpo = await leerCuerpo(request)
      if (!esRegistro(cuerpo) || typeof cuerpo.disponible !== 'boolean'
        || Object.keys(cuerpo).some(campo => !['disponible', 'idSucursal'].includes(campo))
        || ('idSucursal' in cuerpo && !idValido(cuerpo.idSucursal))) {
        throw new ErrorProducto(400, 'Enviá disponible como true o false y, si corresponde, una sucursal válida.')
      }
      const solicitada = cuerpo.idSucursal as number | undefined
      if (idSucursalAsignada !== null && solicitada !== undefined && solicitada !== idSucursalAsignada) {
        throw new ErrorProducto(403, 'Solo podés cambiar la disponibilidad de tu sucursal.')
      }
      const idSucursal = idSucursalAsignada ?? solicitada
      if (!idValido(idSucursal)) throw new ErrorProducto(400, 'Indicá la sucursal del producto.')
      const pausadoLocal = !cuerpo.disponible
      const producto = await db.$transaction(async tx => {
        // El supervisor puede volver a vender un producto dado de baja sin activarlo en otros locales:
        // allá entra como pausado (igual que se veía) y cada uno decide cuándo habilitarlo.
        if (rol === 'supervisor' && !pausadoLocal) {
          const reactivado = await tx.producto.updateMany({
            where: {
              idProducto, activo: false, categoria: { activa: true },
              sucursales: { some: { idSucursal, disponible: true, sucursal: { activa: true } } },
            },
            data: { activo: true },
          })
          if (reactivado.count === 1) {
            await tx.sucursalProducto.updateMany({
              where: { idProducto, idSucursal: { notIn: [idSucursal] } }, data: { pausadoLocal: true },
            })
          }
        }
        const cambio = await tx.sucursalProducto.updateMany({
          where: {
            idSucursal, idProducto, disponible: true, sucursal: { activa: true },
            producto: { activo: true, categoria: { activa: true } },
          },
          data: { pausadoLocal },
        })
        if (cambio.count !== 1) throw new ErrorProducto(404, 'El producto no está activo y asignado a esta sucursal.')
        return tx.producto.findUniqueOrThrow({ where: { idProducto }, select: camposProductoEn(idSucursalAsignada) })
      }, { isolationLevel: 'Serializable' })
      return responder({ mensaje: pausadoLocal ? 'Producto pausado en esta sucursal.' : 'Se quitó la pausa del producto en esta sucursal.', producto: presentarProducto(producto, idSucursalAsignada) })
    }, lectoresCatalogo),

    listarCategorias: (request: Request) => proteger(request, false, async () => {
      const categorias = await db.categoria.findMany({
        select: camposCategoria,
        orderBy: [{ orden: 'asc' }, { nombre: 'asc' }, { idCategoria: 'asc' }],
      })
      return responder({ categorias })
    }, soloAdmin),

    crearCategoria: (request: Request) => proteger(request, true, async (rol) => {
      const datos = validarCategoria(await leerCuerpo(request), false)
      // Sin indicarlo, arranca según el nombre de la categoría (Bebidas: no).
      const porDefecto = aclaracionesPorDefecto(datos.nombre!)
      const categoria = await db.categoria.create({
        data: {
          permiteAclaraciones: rol === 'admin' ? datos.permiteAclaraciones ?? porDefecto : porDefecto,
          nombre: datos.nombre!,
          descripcion: datos.descripcion ?? null,
          orden: datos.orden!,
          nombresVariaciones: datos.nombresVariaciones ?? [],
        },
        select: camposCategoria,
      })
      return responder({ categoria }, 201)
    }),

    editarCategoria: (request: Request, id: string) => proteger(request, true, async (rol) => {
      const idCategoria = leerId(id)
      const datos = validarCategoria(await leerCuerpo(request), true)
      const existe = await db.categoria.findUnique({ where: { idCategoria }, select: { idCategoria: true, permiteAclaraciones: true } })
      if (!existe) throw new ErrorProducto(404, 'Categoría no encontrada.')
      // Vale para todas las sucursales: solo el administrador lo cambia.
      if (rol !== 'admin' && datos.permiteAclaraciones !== undefined && datos.permiteAclaraciones !== existe.permiteAclaraciones) {
        throw new ErrorProducto(403, 'Solo el administrador puede cambiar si una categoría permite aclaraciones.')
      }
      if (datos.activa === false) {
        const productosActivos = await db.producto.count({ where: { idCategoria, activo: true } })
        if (productosActivos > 0) {
          throw new ErrorProducto(
            409,
            `La categoría tiene ${productosActivos} producto(s) activo(s). Movelos o desactivalos primero.`,
          )
        }
      }
      const categoria = await db.categoria.update({
        where: { idCategoria }, data: datos, select: camposCategoria,
      })
      return responder({ categoria })
    }),

    desactivarCategoria: (request: Request, id: string) => proteger(request, true, async () => {
      const idCategoria = leerId(id)
      const categoria = await db.$transaction(async (tx) => {
        const actual = await tx.categoria.findUnique({ where: { idCategoria } })
        if (!actual) throw new ErrorProducto(404, 'Categoría no encontrada.')
        const productosActivos = await tx.producto.count({ where: { idCategoria, activo: true } })
        if (productosActivos > 0) {
          throw new ErrorProducto(
            409,
            `La categoría tiene ${productosActivos} producto(s) activo(s). Movelos o desactivalos primero.`,
          )
        }
        return tx.categoria.update({
          where: { idCategoria }, data: { activa: false }, select: camposCategoria,
        })
      }, { isolationLevel: 'Serializable' })
      return responder({ mensaje: 'Categoría desactivada.', categoria })
    }),

    // ----- Extras: catálogo del admin y consulta local del supervisor -----

    listarExtras: (request: Request) => proteger(request, false, async (_rol, idSucursal) => {
      const productoLocal = idSucursal === null ? null : productoParaExtrasEn(idSucursal)
      const resultado = await db.$transaction(async (tx) => ({
        categorias: await tx.categoria.findMany({
          where: { activa: true, ...(productoLocal ? { productos: { some: productoLocal } } : {}) },
          select: { idCategoria: true, nombre: true },
          orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
        }),
        productos: await tx.producto.findMany({
          where: productoLocal ?? { activo: true, categoria: { activa: true } },
          select: { idProducto: true, idCategoria: true, nombre: true },
          orderBy: [{ nombre: 'asc' }, { idProducto: 'asc' }],
        }),
        extras: await tx.extra.findMany({
          where: {
            categoria: { activa: true },
            ...(productoLocal ? { activo: true, productos: { some: { producto: productoLocal } } } : {}),
          },
          select: {
            ...camposExtra,
            productos: {
              ...camposExtra.productos,
              where: { producto: productoLocal ?? { activo: true } },
            },
          },
          orderBy: [{ nombre: 'asc' }, { idExtra: 'asc' }],
        }),
      }), { isolationLevel: 'RepeatableRead' })
      return responder(resultado)
    }),

    crearExtra: (request: Request) => proteger(request, true, async () => {
      const datos = validarExtra(await leerCuerpo(request), false)
      const extra = await db.$transaction(async (tx) => {
        await categoriaActiva(tx, datos.idCategoria!)
        await nombreExtraDisponible(tx, datos.nombre!, datos.idCategoria!)
        await productosDeCategoria(tx, datos.idProductos!, datos.idCategoria!)
        return tx.extra.create({
          data: {
            idCategoria: datos.idCategoria!,
            nombre: datos.nombre!,
            precioAdicional: datos.precioAdicional!,
            productos: { create: datos.idProductos!.map((idProducto) => ({ idProducto })) },
          },
          select: camposExtra,
        })
      }, { isolationLevel: 'Serializable' })
      return responder({ extra }, 201)
    }, soloAdmin),

    editarExtra: (request: Request, id: string) => proteger(request, true, async () => {
      const idExtra = leerId(id)
      const datos = validarExtra(await leerCuerpo(request), true)
      const extra = await db.$transaction(async (tx) => {
        const actual = await tx.extra.findUnique({ where: { idExtra } })
        if (!actual) throw new ErrorProducto(404, 'Extra no encontrado.')
        if (datos.activo === true) await categoriaActiva(tx, actual.idCategoria)
        if (datos.nombre !== undefined) {
          await nombreExtraDisponible(tx, datos.nombre, actual.idCategoria, idExtra)
        }
        const { idProductos, idCategoria: _ignorada, ...cambiosExtra } = datos
        if (idProductos !== undefined) {
          await productosDeCategoria(tx, idProductos, actual.idCategoria)
          // Reemplaza solo las asignaciones a productos activos.
          await tx.productoExtra.deleteMany({ where: { idExtra, producto: { activo: true } } })
          if (idProductos.length > 0) {
            await tx.productoExtra.createMany({ data: idProductos.map((idProducto) => ({ idProducto, idExtra })) })
          }
        }
        if (Object.keys(cambiosExtra).length > 0) {
          await tx.extra.update({ where: { idExtra }, data: cambiosExtra })
        }
        return tx.extra.findUniqueOrThrow({ where: { idExtra }, select: camposExtra })
      }, { isolationLevel: 'Serializable' })
      return responder({ extra })
    }, soloAdmin),

    desactivarExtra: (request: Request, id: string) => proteger(request, true, async () => {
      // No se borra: puede estar en pedidos anteriores.
      const extra = await db.extra.update({
        where: { idExtra: leerId(id) }, data: { activo: false }, select: camposExtra,
      })
      return responder({ mensaje: 'Extra desactivado.', extra })
    }, soloAdmin),
  }
}
