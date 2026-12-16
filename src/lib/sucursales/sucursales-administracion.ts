import type { PrismaClient, Prisma } from '@prisma/client'
import {
  ErrorSucursal, MAX_SUCURSALES, MENSAJE_SIN_ENTREGA, elegirSlug, generarSlug, idValido, leerId, leerCuerpo,
  validarSucursal,
} from './sucursales-validacion'
import { validarLocalidadNueva } from './localidades-validacion'
import { coberturaConfigurada, coordenadasValidas, MENSAJE_ZONAS, type ZonaDelivery } from './radio-delivery'
import { localidadesCercanas, ubicarLocal } from './geocodificacion'
import { camposZonas } from './cobertura-delivery'
import { textoHorario } from './horario-bloques'
import { estaAbierta } from './horario-online'
import { excesoSucursales } from '@/lib/negocio/limites-modo'
import { obtenerModo } from '@/lib/negocio/modo'

type Sesion = { user: { idUsuario: number } } | null

const camposSucursal = {
  idSucursal: true, nombre: true, slug: true, direccion: true, whatsapp: true, horario: true, linkMaps: true, activa: true,
  ofreceRetiro: true, ofreceDelivery: true, idLocalidad: true,
  horarios: { select: { diaSemana: true, abreMin: true, cierraMin: true } },
  latitud: true, longitud: true, localidadesDelivery: camposZonas,
  localidad: { select: { idLocalidad: true, nombre: true, provincia: { select: { idProvincia: true, nombre: true } } } },
} satisfies Prisma.SucursalSelect

function responder(datos: unknown, estado = 200) {
  return Response.json(datos, { status: estado, headers: { 'Cache-Control': 'no-store' } })
}

function responderError(error: unknown) {
  if (error instanceof ErrorSucursal) return responder({ error: error.message }, error.estado)
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? error.code : null
  if (codigo === 'P2025') return responder({ error: 'No se encontró el registro solicitado.' }, 404)
  if (codigo === 'P2002') return responder({ error: 'Ya existe una sucursal con esos datos.' }, 409)
  // Conflicto de la transacción serializable (otra alta al mismo tiempo).
  if (codigo === 'P2034') return responder({ error: 'Otra operación se cruzó con esta. Intentá nuevamente.' }, 409)
  return responder({ error: 'No se pudo completar la operación. Intentá nuevamente más tarde.' }, 500)
}

// Tope de sucursales para un alta de `nuevas` sucursales. Tiene que correr dentro de
// una transacción serializable junto con las altas, así el conteo no queda viejo.
export async function verificarTopeSucursales(tx: Prisma.TransactionClient, nuevas: number) {
  // En los modos de un solo local (emprendedor y equipo chico) no se suman sucursales.
  const porModo = await excesoSucursales(tx, nuevas)
  if (porModo) throw new ErrorSucursal(409, porModo)
  const total = await tx.sucursal.count()
  if (total + nuevas > MAX_SUCURSALES) {
    throw new ErrorSucursal(409, total >= MAX_SUCURSALES
      ? `Llegaste al máximo de ${MAX_SUCURSALES} sucursales.`
      : `Podés cargar ${MAX_SUCURSALES - total} sucursales más como máximo (tope de ${MAX_SUCURSALES}).`)
  }
}

// Sin ninguna sucursal activa el sistema vuelve a quedar "sin configurar" y el panel se
// bloquea (ver lib/negocio/configuracion-inicial.ts), así que la última activa no se desactiva.
async function exigirOtraSucursalActiva(tx: Prisma.TransactionClient, idSucursal: number) {
  const otrasActivas = await tx.sucursal.count({ where: { activa: true, idSucursal: { not: idSucursal } } })
  if (otrasActivas === 0) {
    throw new ErrorSucursal(409, 'No podés desactivar la única sucursal activa.')
  }
}

// Alta de una sucursal dentro de una transacción ya abierta (la usan el alta de
// Sucursales y la configuración inicial). No controla el tope: eso lo hace cada llamador
// con verificarTopeSucursales, porque uno crea una sola y el otro varias juntas.
export async function crearSucursalEnTransaccion(tx: Prisma.TransactionClient, cuerpo: unknown) {
  const { campos: preparados, localidadNueva } = separarLocalidadNueva(cuerpo)
  const { campos, ubicacion } = separarUbicacion(preparados)
  let idLocalidad = campos.idLocalidad
  if (!idLocalidad && localidadNueva) idLocalidad = await crearLocalidad(tx, localidadNueva)
  const { zonasDelivery = [], ...datos } = validarSucursal({ ...campos, idLocalidad }, false)
  if (datos.ofreceDelivery && !coberturaConfigurada({ ...ubicacion, cantidadZonas: zonasDelivery.length })) {
    throw new ErrorSucursal(400, 'Elegí las localidades de delivery y revisá la dirección de la sucursal antes de ofrecer delivery.')
  }
  const { idSucursal } = await tx.sucursal.create({ data: { ...datos, ...ubicacion, slug: await slugLibre(tx, datos.nombre) }, select: { idSucursal: true } })
  await guardarZonas(tx, idSucursal, zonasDelivery)
  // Cada sucursal arranca con una caja, así el local que usa una sola no tiene que configurar nada.
  await tx.caja.create({ data: { idSucursal, nombre: 'Caja 1' } })
  return tx.sucursal.findUniqueOrThrow({ where: { idSucursal }, select: camposSucursal })
}

// Reemplaza las localidades de delivery de la sucursal. Las que todavía no existen en la
// tabla Localidad se crean (con su provincia), igual que la localidad del local.
async function guardarZonas(tx: Prisma.TransactionClient, idSucursal: number, zonas: ZonaDelivery[]) {
  await tx.sucursalLocalidad.deleteMany({ where: { idSucursal } })
  for (const zona of zonas) {
    const idLocalidad = await crearLocalidad(tx, { nombre: zona.nombre, nombreProvincia: zona.provincia })
    await tx.sucursalLocalidad.create({ data: { idSucursal, idLocalidad, costoEnvio: zona.costo } })
  }
}

// Las zonas guardadas, en el formato que reciben prepararSucursal y el formulario.
function zonasDe(filas: { costoEnvio: number; localidad: { nombre: string; provincia: { nombre: string } } }[]): ZonaDelivery[] {
  return filas.map((z) => ({ nombre: z.localidad.nombre, provincia: z.localidad.provincia.nombre, costo: z.costoEnvio }))
}

type SucursalAnterior = {
  direccion: string; idLocalidad: number; ofreceDelivery: boolean
  zonasDelivery: ZonaDelivery[]; latitud: number | null; longitud: number | null
}

// Georef se consulta fuera de la transacción. La configuración inicial usa el mismo
// paso para que tampoco espere a la red mientras guarda el negocio y las sucursales.
export async function prepararSucursal(db: PrismaClient, cuerpo: unknown, anterior?: SucursalAnterior) {
  const { campos, localidadNueva } = separarLocalidadNueva(cuerpo)
  const nuevaLocalidad = localidadNueva ? validarLocalidadNueva(localidadNueva) : null
  const datos = validarSucursal({ ...campos, ...(!anterior && nuevaLocalidad ? { idLocalidad: 1 } : {}) }, !!anterior)
  const ofreceDelivery = datos.ofreceDelivery ?? anterior?.ofreceDelivery ?? true
  if (!ofreceDelivery) return { ...campos, ...(nuevaLocalidad ? { localidadNueva } : {}), zonasDelivery: [], latitud: null, longitud: null }
  const zonasDelivery = datos.zonasDelivery ?? anterior?.zonasDelivery ?? []
  if (!zonasDelivery.length) throw new ErrorSucursal(400, MENSAJE_ZONAS)
  const direccion = datos.direccion ?? anterior?.direccion
  const idLocalidad = datos.idLocalidad ?? anterior?.idLocalidad
  if (!direccion) throw new ErrorSucursal(400, 'Indicá la dirección de la sucursal.')
  // La ubicación la calcula siempre el servidor: se conserva si el local no se movió.
  const sinMudanza = anterior && !nuevaLocalidad
    && direccion === anterior.direccion && idLocalidad === anterior.idLocalidad
  let latitud = sinMudanza ? anterior.latitud : null
  let longitud = sinMudanza ? anterior.longitud : null
  if (!coordenadasValidas(latitud, longitud)) {
    const localidad = nuevaLocalidad ?? await db.localidad.findUnique({
      where: { idLocalidad: idLocalidad ?? 0 }, select: { nombre: true, provincia: { select: { nombre: true } } },
    })
    if (!localidad) throw new ErrorSucursal(400, 'La localidad de la sucursal no existe.')
    const provincia = 'nombreProvincia' in localidad ? localidad.nombreProvincia : localidad.provincia.nombre
    const punto = await ubicarLocal(direccion, { localidad: localidad.nombre, provincia })
    latitud = punto.latitud
    longitud = punto.longitud
  }
  return { ...campos, ...(nuevaLocalidad ? { localidadNueva } : {}), zonasDelivery, latitud, longitud }
}

// El formulario puede mandar "localidadNueva" (nombre + provincia) en vez de idLocalidad,
// tanto en el alta como en la edición. Se separa del resto porque validarSucursal rechaza
// campos que no conoce.
function separarLocalidadNueva(cuerpo: unknown) {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorSucursal(400, 'Enviá un objeto JSON con los datos de la sucursal.')
  }
  const { localidadNueva, ...campos } = cuerpo as Record<string, unknown>
  return { campos, localidadNueva }
}

// La ubicación que agregó prepararSucursal. No pasa por validarSucursal, que la rechaza
// para que nadie la pueda mandar desde afuera.
function separarUbicacion(preparados: Record<string, unknown>) {
  const { latitud, longitud, ...campos } = preparados
  const ubicacion = latitud === undefined ? {} : { latitud: latitud as number | null, longitud: longitud as number | null }
  return { campos, ubicacion }
}

// Crea la localidad (y su provincia, si hace falta) o reutiliza la que ya existe.
async function crearLocalidad(tx: Prisma.TransactionClient, localidadNueva: unknown) {
  const datosLoc = validarLocalidadNueva(localidadNueva)
  const provincia = await tx.provincia.upsert({
    where: { nombre: datosLoc.nombreProvincia },
    update: {},
    create: { nombre: datosLoc.nombreProvincia },
  })
  const localidad = await tx.localidad.upsert({
    where: { nombre_idProvincia: { nombre: datosLoc.nombre, idProvincia: provincia.idProvincia } },
    update: {},
    create: { nombre: datosLoc.nombre, idProvincia: provincia.idProvincia },
  })
  return localidad.idLocalidad
}

// Slug de la URL pública para un alta. Se busca dentro de la misma transacción serializable,
// así dos altas simultáneas con el mismo nombre no eligen el mismo (y si pasara, el índice
// único lo frena). Tampoco puede tomar un link viejo de otra sucursal: ese sigue redirigiendo.
async function slugLibre(tx: Prisma.TransactionClient, nombre: string) {
  const base = generarSlug(nombre) || 'sucursal'
  const actuales = await tx.sucursal.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })
  const anteriores = await tx.slugAnterior.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })
  return elegirSlug(base, new Set([...actuales, ...anteriores].map((s) => s.slug)))
}

// Cambio del link de la carta. El link actual queda guardado en SlugAnterior y redirige al
// nuevo, así los QR impresos y los links compartidos siguen funcionando.
async function cambiarSlug(
  tx: Prisma.TransactionClient,
  idSucursal: number,
  slugActual: string,
  slugNuevo: string,
) {
  const otraSucursal = await tx.sucursal.findFirst({
    where: { slug: slugNuevo, idSucursal: { not: idSucursal } },
    select: { idSucursal: true },
  })
  if (otraSucursal) throw new ErrorSucursal(409, `El link "/${slugNuevo}" ya lo usa otra sucursal.`)

  const anterior = await tx.slugAnterior.findUnique({ where: { slug: slugNuevo } })
  if (anterior && anterior.idSucursal !== idSucursal) {
    throw new ErrorSucursal(409, `El link "/${slugNuevo}" lo usó otra sucursal y todavía lleva a su carta. Elegí otro.`)
  }
  // Si vuelve a un link que ya había tenido, deja de ser "anterior".
  if (anterior) await tx.slugAnterior.delete({ where: { slug: slugNuevo } })

  await tx.slugAnterior.create({ data: { slug: slugActual, idSucursal } })
}

export function crearControladorSucursales(db: PrismaClient, leerSesion: () => Promise<Sesion>) {
  async function proteger(request: Request, escritura: boolean, accion: () => Promise<Response>) {
    try {
      const sesion = await leerSesion()
      if (!sesion || !idValido(sesion.user?.idUsuario)) {
        throw new ErrorSucursal(401, 'Iniciá sesión para administrar sucursales.')
      }
      const usuario = await db.usuario.findUnique({
        where: { idUsuario: sesion.user.idUsuario },
        select: { activo: true, debeCambiarContrasena: true, rol: { select: { nombre: true } } },
      })
      if (!usuario?.activo || usuario.rol.nombre !== 'admin') {
        throw new ErrorSucursal(403, 'No tenés permiso para administrar sucursales.')
      }
      if (usuario.debeCambiarContrasena) {
        throw new ErrorSucursal(403, 'Primero tenés que cambiar tu contraseña.')
      }
      if (escritura) {
        const origen = request.headers.get('origin')
        if ((origen && origen !== new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
          throw new ErrorSucursal(403, 'La solicitud debe realizarse desde esta aplicación.')
        }
      }
      return await accion()
    } catch (error) {
      return responderError(error)
    }
  }

  return {
    listar: (request: Request) => proteger(request, false, async () => {
      const modo = await obtenerModo(db)
      const [sucursales, localidades] = await db.$transaction([
        db.sucursal.findMany({ select: { ...camposSucursal, pausaPedidosOnline: true }, orderBy: [{ nombre: 'asc' }, { idSucursal: 'asc' }] }),
        db.localidad.findMany({
          select: { idLocalidad: true, nombre: true, provincia: { select: { idProvincia: true, nombre: true } } },
          orderBy: [{ nombre: 'asc' }],
        }),
      ])
      // El horario que se muestra sale del horario cargado (con los días), no del texto viejo.
      // `abierta` es lo mismo que ve el cliente en la carta: horario y pausa de pedidos online.
      return responder({
        sucursales: sucursales.map(({ horarios, pausaPedidosOnline, ...sucursal }) => ({
          ...sucursal,
          horario: textoHorario(horarios),
          pausada: pausaPedidosOnline,
          abierta: estaAbierta({ pausaPedidosOnline, horarios }),
        })),
        localidades,
        modo,
      })
    }),

    // Localidades cercanas a la dirección del local, para elegir a cuáles hacer delivery.
    // Se usa mientras se carga el formulario: la sucursal puede no estar guardada todavía.
    localidadesCercanas: (request: Request) => proteger(request, true, async () => {
      const cuerpo = await leerCuerpo(request)
      const datos = (typeof cuerpo === 'object' && cuerpo !== null && !Array.isArray(cuerpo) ? cuerpo : {}) as Record<string, unknown>
      const texto = (valor: unknown) => (typeof valor === 'string' && valor.trim().length <= 200 ? valor.trim() : '')
      const [direccion, localidad, provincia] = [texto(datos.direccion), texto(datos.localidad), texto(datos.provincia)]
      if (!direccion || !localidad || !provincia) throw new ErrorSucursal(400, 'Completá la localidad y la dirección del local para ver las localidades cercanas.')
      const punto = await ubicarLocal(direccion, { localidad, provincia })
      return responder({ localidades: await localidadesCercanas(punto) })
    }),

    crear: (request: Request) => proteger(request, true, async () => {
      const cuerpo = await prepararSucursal(db, await leerCuerpo(request))

      const sucursal = await db.$transaction(async (tx) => {
        // Se cuenta dentro de la transacción serializable: dos altas simultáneas no pueden
        // pasar juntas el tope.
        await verificarTopeSucursales(tx, 1)
        return crearSucursalEnTransaccion(tx, cuerpo)
      }, { isolationLevel: 'Serializable' })

      return responder({ sucursal }, 201)
    }),

    editar: (request: Request, id: string) => proteger(request, true, async () => {
      const idSucursal = leerId(id)
      const fila = await db.sucursal.findUnique({ where: { idSucursal }, include: { localidadesDelivery: camposZonas } })
      if (!fila) throw new ErrorSucursal(404, 'Sucursal no encontrada.')
      const anterior = { ...fila, zonasDelivery: zonasDe(fila.localidadesDelivery) }
      // Igual que en el alta: al editar también se puede cargar una localidad nueva.
      const preparado = await prepararSucursal(db, await leerCuerpo(request), anterior)
      const { campos: preparados, localidadNueva } = separarLocalidadNueva(preparado)
      const { campos, ubicacion } = separarUbicacion(preparados)
      const datosValidados = validarSucursal(campos, true)
      const sucursal = await db.$transaction(async (tx) => {
        const actual = await tx.sucursal.findUnique({ where: { idSucursal }, include: { localidadesDelivery: camposZonas } })
        if (!actual) throw new ErrorSucursal(404, 'Sucursal no encontrada.')
        if ((['direccion', 'idLocalidad', 'ofreceDelivery', 'latitud', 'longitud'] as const).some(campo => actual[campo] !== anterior[campo])
          || JSON.stringify(actual.localidadesDelivery) !== JSON.stringify(fila.localidadesDelivery)) {
          throw new ErrorSucursal(409, 'La ubicación o la cobertura cambió. Actualizá la sucursal e intentá nuevamente.')
        }
        const datos = !datosValidados.idLocalidad && localidadNueva
          ? { ...datosValidados, idLocalidad: await crearLocalidad(tx, localidadNueva) }
          : datosValidados
        if (datos.activa === false && actual.activa) await exigirOtraSucursalActiva(tx, idSucursal)
        // Reactivar editando cuenta igual que con "Activar": respeta el límite del modo.
        if (datos.activa === true && !actual.activa) {
          const porModo = await excesoSucursales(tx, 1)
          if (porModo) throw new ErrorSucursal(409, porModo)
        }
        // Si viene una sola forma de entrega, la regla se revisa junto con la que ya tiene.
        const retiro = datos.ofreceRetiro ?? actual.ofreceRetiro
        const delivery = datos.ofreceDelivery ?? actual.ofreceDelivery
        if (!retiro && !delivery) throw new ErrorSucursal(400, MENSAJE_SIN_ENTREGA)

        const { slug, zonasDelivery, ...cambios } = datos
        if (slug !== undefined && slug !== actual.slug) await cambiarSlug(tx, idSucursal, actual.slug, slug)
        await tx.sucursal.update({ where: { idSucursal }, data: { ...cambios, ...ubicacion, ...(slug !== undefined ? { slug } : {}) } })
        if (zonasDelivery !== undefined) await guardarZonas(tx, idSucursal, zonasDelivery)
        return tx.sucursal.findUniqueOrThrow({ where: { idSucursal }, select: camposSucursal })
      }, { isolationLevel: 'Serializable' })
      return responder({ sucursal })
    }),

    desactivar: (request: Request, id: string) => proteger(request, true, async () => {
      const idSucursal = leerId(id)
      const sucursal = await db.$transaction(async (tx) => {
        await exigirOtraSucursalActiva(tx, idSucursal)
        return tx.sucursal.update({ where: { idSucursal }, data: { activa: false }, select: camposSucursal })
      }, { isolationLevel: 'Serializable' })
      return responder({ mensaje: 'Sucursal desactivada.', sucursal })
    }),

    activar: (request: Request, id: string) => proteger(request, true, async () => {
      const idSucursal = leerId(id)
      const sucursal = await db.$transaction(async (tx) => {
        const actual = await tx.sucursal.findUnique({ where: { idSucursal }, select: { activa: true } })
        if (actual && !actual.activa) {
          const porModo = await excesoSucursales(tx, 1)
          if (porModo) throw new ErrorSucursal(409, porModo)
        }
        return tx.sucursal.update({ where: { idSucursal }, data: { activa: true }, select: camposSucursal })
      }, { isolationLevel: 'Serializable' })
      return responder({ mensaje: 'Sucursal activada.', sucursal })
    }),
  }
}
