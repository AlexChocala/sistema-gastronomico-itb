import type { PrismaClient, Prisma } from '@prisma/client'
import { ErrorConfiguracion, validarNegocio } from './negocio-validacion'
import { ErrorSucursal, idValido, leerCuerpo } from '@/lib/sucursales/sucursales-validacion'
import { urlLogoNegocio } from './negocio'
import { ErrorImagen, subirImagen, quitarImagen } from '@/lib/storage/imagenes'
import { esModo, INFO_MODOS, reglasDelModo, type ModoSistema } from './modos'
import { obtenerModo } from './modo'

// Lo que falta ajustar antes de pasar a un modo más chico: cuántos hay activos y cuántos
// permite el modo. Se desactiva (no se borra), así el historial queda.
export interface RequisitoModo {
  // 'reasignar': personas activas que trabajan en una sucursal desactivada (no podrían operar).
  // 'soloAdmin': en emprendedor el único usuario activo tiene que ser un administrador.
  que: 'usuarios' | 'sucursales' | 'reasignar' | 'soloAdmin'
  activos: number
  maximo: number
}

export async function requisitosParaModo(db: Prisma.TransactionClient | PrismaClient, modo: ModoSistema): Promise<RequisitoModo[]> {
  const reglas = reglasDelModo(modo)
  const [usuarios, sucursales] = await Promise.all([
    db.usuario.count({ where: { activo: true } }),
    db.sucursal.count({ where: { activa: true } }),
  ])
  const faltan: RequisitoModo[] = []
  if (reglas.maxUsuarios !== null && usuarios > reglas.maxUsuarios) faltan.push({ que: 'usuarios', activos: usuarios, maximo: reglas.maxUsuarios })
  if (reglas.unaSolaSucursal && sucursales > 1) faltan.push({ que: 'sucursales', activos: sucursales, maximo: 1 })
  if (modo === 'emprendedor') {
    const otrosRoles = await db.usuario.count({ where: { activo: true, rol: { nombre: { not: 'admin' } } } })
    if (otrosRoles > 0) faltan.push({ que: 'soloAdmin', activos: otrosRoles, maximo: 0 })
  }
  if (reglas.unaSolaSucursal) {
    const sinLocal = await db.usuario.count({ where: { activo: true, sucursal: { activa: false } } })
    if (sinLocal > 0) faltan.push({ que: 'reasignar', activos: sinLocal, maximo: 0 })
  }
  return faltan
}

type Sesion = { user: { idUsuario: number } } | null

const camposNegocio = {
  nombre: true, descripcion: true, logoPath: true, instagram: true, tiktok: true, facebook: true,
  transferenciaAlias: true, transferenciaCuit: true, transferenciaTitular: true,
} satisfies Prisma.NegocioSelect

type FilaNegocio = Prisma.NegocioGetPayload<{ select: typeof camposNegocio }>

// En los datos generales del negocio se devuelve la URL mostrable y si hay logo.
function aRespuesta({ logoPath, ...resto }: FilaNegocio) {
  return { ...resto, logoUrl: urlLogoNegocio(logoPath), tieneLogo: logoPath !== null }
}

function responder(datos: unknown, estado = 200) {
  return Response.json(datos, { status: estado, headers: { 'Cache-Control': 'no-store' } })
}

function responderError(error: unknown) {
  // ErrorSucursal llega desde leerCuerpo (compartido con la API de Sucursales).
  if (error instanceof ErrorConfiguracion || error instanceof ErrorSucursal || error instanceof ErrorImagen) {
    return responder({ error: error.message }, error.estado)
  }
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
  // P2025: no existe la fila del negocio (update sobre un registro inexistente).
  if (codigo === 'P2025') return responder({ error: 'Todavía no se completó la configuración inicial.' }, 404)
  if (codigo === 'P2034') return responder({ error: 'Otra operación se cruzó con esta. Intentá nuevamente.' }, 409)
  return responder({ error: 'No se pudo completar la operación. Intentá nuevamente más tarde.' }, 500)
}

export function crearControladorNegocio(db: PrismaClient, leerSesion: () => Promise<Sesion>) {
  // Misma protección que Usuarios y Sucursales: sesión, admin activo, contraseña ya
  // cambiada y, en las escrituras, solicitud desde esta misma aplicación.
  async function proteger(request: Request, escritura: boolean, accion: () => Promise<Response>) {
    try {
      const sesion = await leerSesion()
      if (!sesion || !idValido(sesion.user?.idUsuario)) {
        throw new ErrorConfiguracion(401, 'Iniciá sesión para administrar la configuración.')
      }
      const usuario = await db.usuario.findUnique({
        where: { idUsuario: sesion.user.idUsuario },
        select: { activo: true, debeCambiarContrasena: true, rol: { select: { nombre: true } } },
      })
      if (!usuario?.activo || usuario.rol.nombre !== 'admin') {
        throw new ErrorConfiguracion(403, 'No tenés permiso para administrar la configuración.')
      }
      if (usuario.debeCambiarContrasena) {
        throw new ErrorConfiguracion(403, 'Primero tenés que cambiar tu contraseña.')
      }
      if (escritura) {
        const origen = request.headers.get('origin')
        if ((origen && origen !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
          throw new ErrorConfiguracion(403, 'La solicitud debe realizarse desde esta aplicación.')
        }
      }
      return await accion()
    } catch (error) {
      return responderError(error)
    }
  }

  async function gestionarLogo(request: Request, borrar: boolean) {
    const actual = await db.negocio.findUnique({ where: { idNegocio: 1 }, select: { logoPath: true } })
    if (!actual) throw new ErrorConfiguracion(404, 'Todavía no se completó la configuración inicial.')
    const guardar = async (esperada: string | null, nueva: string | null) => {
      const resultado = await db.negocio.updateMany({
        where: { idNegocio: 1, logoPath: esperada }, data: { logoPath: nueva },
      })
      return resultado.count === 1
    }
    if (borrar) await quitarImagen('logo', actual.logoPath, guardar)
    else await subirImagen(request, 'logo', 1, actual.logoPath, guardar)
    const negocio = await db.negocio.findUniqueOrThrow({ where: { idNegocio: 1 }, select: camposNegocio })
    return responder({
      mensaje: borrar ? 'Logo eliminado.' : 'Logo guardado.',
      imagen: { ruta: negocio.logoPath, url: urlLogoNegocio(negocio.logoPath) },
      negocio: aRespuesta(negocio),
    })
  }

  return {
    obtener: (request: Request) => proteger(request, false, async () => {
      const negocio = await db.negocio.findUnique({ where: { idNegocio: 1 }, select: camposNegocio })
      if (!negocio) throw new ErrorConfiguracion(404, 'Todavía no se completó la configuración inicial.')
      return responder({ negocio: aRespuesta(negocio) })
    }),

    editar: (request: Request) => proteger(request, true, async () => {
      const datos = validarNegocio(await leerCuerpo(request), true)
      const negocio = await db.negocio.update({ where: { idNegocio: 1 }, data: datos, select: camposNegocio })
      return responder({ mensaje: 'Cambios guardados.', negocio: aRespuesta(negocio) })
    }),

    // Cambio de modo (cualquier administrador). Si el modo nuevo permite menos usuarios o
    // sucursales de las que hay activas, no cambia nada y devuelve qué falta ajustar.
    cambiarModo: (request: Request) => proteger(request, true, async () => {
      const cuerpo = await leerCuerpo(request)
      const modo = (cuerpo as { modo?: unknown } | null)?.modo
      if (!esModo(modo)) throw new ErrorConfiguracion(400, 'Elegí emprendedor, equipo chico o equipo grande.')
      const resultado = await db.$transaction(async (tx) => {
        const faltan = await requisitosParaModo(tx, modo)
        if (faltan.length > 0) return { faltan }
        await tx.negocio.update({ where: { idNegocio: 1 }, data: { modo } })
        return { faltan }
      }, { isolationLevel: 'Serializable' })
      if (resultado.faltan.length > 0) {
        return responder({
          error: `Para pasar a ${INFO_MODOS[modo].titulo} primero hay que ajustar algunas cosas.`,
          requisitos: resultado.faltan,
        }, 409)
      }
      return responder({ mensaje: `Listo: el sistema está en modo ${INFO_MODOS[modo].titulo}.`, modo: await obtenerModo(db) })
    }),

    subirLogo: (request: Request) => proteger(request, true, () => gestionarLogo(request, false)),

    quitarLogo: (request: Request) => proteger(request, true, () => gestionarLogo(request, true)),
  }
}
