import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import type { PrismaClient, Prisma } from '@prisma/client'
import { crearControladorProductos } from '../src/lib/productos/productos-administracion'
import { comboDisponible, gruposComboDe, gruposVigentes } from '../src/lib/combos/combos-consultas'
import { grupoSinOpcionesEn } from '../src/lib/productos/disponibilidad-productos'

type Filtro = Record<string, unknown>
type Seleccion = {
  sucursales?: { where: { idSucursal?: number; disponible?: boolean } }
  _count?: false | { select: { gruposCombo: { where: Filtro } } }
}
type GrupoPrueba = {
  nombre: string; cantidad: number
  opciones: { idProducto: number; idVariacion?: number | null; variacion?: { disponible: boolean } | null }[]
}

// Intérprete limitado de los filtros usados por el controlador: simula relaciones y
// operadores de Prisma para verificar resultados y conteos, sin conectarse a una base.
function coincideFiltro(valor: unknown, filtro: unknown): boolean {
  if (filtro === null || typeof filtro !== 'object') return valor === filtro
  return Object.entries(filtro).every(([clave, esperado]) => {
    const lista = Array.isArray(esperado) ? esperado : [esperado]
    if (clave === 'AND') return lista.every(condicion => coincideFiltro(valor, condicion))
    if (clave === 'OR') return lista.some(condicion => coincideFiltro(valor, condicion))
    if (clave === 'NOT') return lista.every(condicion => !coincideFiltro(valor, condicion))
    if (clave === 'some') return Array.isArray(valor) && valor.some(item => coincideFiltro(item, esperado))
    if (clave === 'none') return Array.isArray(valor) && valor.every(item => !coincideFiltro(item, esperado))
    if (clave === 'every') return Array.isArray(valor) && valor.every(item => coincideFiltro(item, esperado))
    if (clave === 'contains') return typeof valor === 'string' && typeof esperado === 'string' && valor.toLowerCase().includes(esperado.toLowerCase())
    if (clave === 'mode') return true
    if (clave === 'not') return valor !== esperado
    if (valor === null || typeof valor !== 'object') return false
    return coincideFiltro((valor as Record<string, unknown>)[clave], esperado)
  })
}

function escenario() {
  const usuario = { activo: true, debeCambiarContrasena: false, rol: { nombre: 'supervisor' }, idSucursal: 1 as number | null, sucursal: { activa: true } }
  const productos = [1, 2, 3].map(idProducto => ({
    idProducto, nombre: 'Producto ' + idProducto, descripcion: null, precio: 1000,
    activo: true, idCategoria: 1, imagenPath: null,
    categoria: { idCategoria: 1, nombre: 'Comidas', activa: true },
    variaciones: [], extras: [], gruposCombo: [] as GrupoPrueba[],
  }))
  const asignaciones = [
    { idProducto: 1, idSucursal: 1, disponible: true, pausadoLocal: false },
    { idProducto: 1, idSucursal: 2, disponible: true, pausadoLocal: false },
    { idProducto: 2, idSucursal: 2, disponible: true, pausadoLocal: false },
    { idProducto: 3, idSucursal: 1, disponible: false, pausadoLocal: false },
  ]
  let escrituras = 0
  const conRelaciones = (producto: typeof productos[number]) => ({
    ...producto,
    sucursales: asignaciones.filter(a => a.idProducto === producto.idProducto),
    gruposCombo: producto.gruposCombo.map(grupo => ({ idCategoria: null, ...grupo, opciones: grupo.opciones.map(opcion => {
      const componente = productos.find(p => p.idProducto === opcion.idProducto)
      return {
        ...opcion, idVariacion: opcion.idVariacion ?? null, variacion: opcion.variacion ?? null,
        producto: componente ? { ...componente, sucursales: asignaciones.filter(a => a.idProducto === componente.idProducto) } : null,
      }
    }) })),
  })
  const coincide = (producto: typeof productos[number], where: Filtro = {}) => coincideFiltro(conRelaciones(producto), where)
  const leer = (idProducto: number, select?: Seleccion) => {
    const producto = productos.find(p => p.idProducto === idProducto)
    if (!producto) return null
    const filtro = select?.sucursales?.where
    return structuredClone({ ...producto,
      ...(select?._count ? { _count: { gruposCombo: conRelaciones(producto).gruposCombo.filter(grupo => coincideFiltro(grupo, select._count && select._count.select.gruposCombo.where)).length } } : {}),
      sucursales: asignaciones.filter(a => a.idProducto === idProducto
      && (filtro?.idSucursal === undefined || a.idSucursal === filtro.idSucursal)
      && (filtro?.disponible === undefined || a.disponible === filtro.disponible))
      .map(a => ({ ...a, sucursal: { nombre: 'Sucursal ' + a.idSucursal } })) })
  }
  const doble = {
    usuario: { findUnique: async () => structuredClone(usuario) },
    producto: {
      findMany: async ({ where, select, skip = 0, take }: { where?: Filtro; select?: Seleccion; skip?: number; take?: number }) => productos.filter(p => coincide(p, where)).slice(skip, take === undefined ? undefined : skip + take).map(p => leer(p.idProducto, select)),
      count: async ({ where }: { where?: Filtro }) => productos.filter(p => coincide(p, where)).length,
      findUnique: async ({ where, select }: { where: { idProducto: number }; select?: Seleccion }) => leer(where.idProducto, select),
      findUniqueOrThrow: async ({ where, select }: { where: { idProducto: number }; select?: Seleccion }) => {
        const producto = leer(where.idProducto, select)
        assert.ok(producto)
        return producto
      },
      findFirst: async () => null,
      updateMany: async ({ where }: { where: { idProducto: number; sucursales: { some: { idSucursal: number } } } }) => {
        const producto = productos.find(p => p.idProducto === where.idProducto)
        const asignado = asignaciones.some(a => a.idProducto === where.idProducto && a.idSucursal === where.sucursales.some.idSucursal && a.disponible)
        if (!producto || producto.activo || !producto.categoria.activa || !asignado) return { count: 0 }
        producto.activo = true
        escrituras++
        return { count: 1 }
      },
      update: async ({ where, data }: { where: { idProducto: number }; data: { precio?: number; activo?: boolean } }) => {
        const producto = productos.find(p => p.idProducto === where.idProducto)!
        if (data.precio !== undefined) producto.precio = data.precio
        if (data.activo !== undefined) producto.activo = data.activo
        escrituras++
        return leer(producto.idProducto)
      },
    },
    sucursal: {
      count: async ({ where }: { where: { idSucursal: { in: number[] } } }) => where.idSucursal.in.filter(id => [1, 2].includes(id)).length,
      findMany: async ({ where }: { where: { idSucursal?: number } }) => [1, 2].filter(id => where.idSucursal === undefined || id === where.idSucursal)
        .map(idSucursal => ({ idSucursal, nombre: 'Sucursal ' + idSucursal })),
    },
    categoria: { findMany: async () => [{ idCategoria: 1, nombre: 'Comidas', nombresVariaciones: [] }] },
    extra: { findMany: async () => [] },
    sucursalProducto: {
      findUnique: async ({ where }: { where: { idSucursal_idProducto: { idSucursal: number; idProducto: number } } }) => asignaciones.find(a => a.idProducto === where.idSucursal_idProducto.idProducto && a.idSucursal === where.idSucursal_idProducto.idSucursal) ?? null,
      updateMany: async ({ where, data }: {
        where: { idProducto: number; idSucursal: number | { notIn: number[] }; disponible?: boolean; producto?: { activo: boolean; categoria: { activa: boolean } } }
        data: { disponible?: boolean; pausadoLocal?: boolean }
      }) => {
        const producto = productos.find(p => p.idProducto === where.idProducto)
        if (where.producto && (!producto?.activo || !producto.categoria.activa)) return { count: 0 }
        const ids = where.idSucursal
        const filas = asignaciones.filter(a => a.idProducto === where.idProducto
          && (typeof ids === 'number' ? a.idSucursal === ids : !ids.notIn.includes(a.idSucursal))
          && (where.disponible === undefined || a.disponible === where.disponible))
        for (const fila of filas) Object.assign(fila, data)
        escrituras += filas.length
        return { count: filas.length }
      },
      upsert: async ({ where, update, create }: {
        where: { idSucursal_idProducto: { idSucursal: number; idProducto: number } }
        update: { disponible: boolean }
        create: { idSucursal: number; idProducto: number; disponible: boolean }
      }) => {
        const fila = asignaciones.find(a => a.idSucursal === where.idSucursal_idProducto.idSucursal && a.idProducto === where.idSucursal_idProducto.idProducto)
        if (fila) Object.assign(fila, update)
        else asignaciones.push({ ...create, pausadoLocal: false })
        escrituras++
      },
    },
    $queryRaw: async () => [{ activo: true }],
    $transaction: async <T>(accion: (tx: PrismaClient) => Promise<T>) => accion(db),
  }
  const db = doble as unknown as PrismaClient
  const controlador = (conSesion = true) => crearControladorProductos(db, async () => conSesion ? { user: { idUsuario: 1 } } : null)
  return { usuario, productos, asignaciones, db, controlador, escrituras: () => escrituras }
}

function request(cuerpo?: unknown, query = '') {
  return new Request('http://localhost/api/productos/gestion' + query, {
    method: cuerpo === undefined ? 'GET' : 'PATCH', headers: { 'content-type': 'application/json', origin: 'http://localhost' },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  })
}

test('supervisor y empleado no pueden escribir el catálogo global, ni siquiera enviando solicitudes manuales', async () => {
  const e = escenario()
  const metodos = ['crear', 'editar', 'desactivar', 'subirImagen', 'quitarImagen', 'importar', 'crearCategoria', 'editarCategoria', 'desactivarCategoria', 'crearExtra', 'editarExtra', 'desactivarExtra'] as const
  for (const rol of ['supervisor', 'empleado']) {
    e.usuario.rol.nombre = rol
    const c = e.controlador()
    for (const metodo of metodos) {
      const ejecutar = c[metodo] as (r: Request, id: string) => Promise<Response>
      assert.equal((await ejecutar(request({ precio: 9999, activo: false }), '1')).status, 403, rol + ': ' + metodo)
    }
  }
  assert.equal(e.escrituras(), 0)
})

test('el supervisor consulta extras solo de sus productos, incluso si están pausados', async () => {
  const e = escenario()
  e.asignaciones[0].pausadoLocal = true
  const extras = [
    { idExtra: 1, idCategoria: 1, nombre: 'Queso', activo: true, categoria: { activa: true }, ids: [1, 2] },
    { idExtra: 2, idCategoria: 1, nombre: 'Solo otro local', activo: true, categoria: { activa: true }, ids: [2] },
    { idExtra: 3, idCategoria: 1, nombre: 'Inactivo', activo: false, categoria: { activa: true }, ids: [1] },
    { idExtra: 4, idCategoria: 1, nombre: 'Sin asignar', activo: true, categoria: { activa: true }, ids: [] },
  ].map(extra => ({ ...extra, productos: extra.ids.map(idProducto => ({
    idProducto, producto: { ...e.productos.find(p => p.idProducto === idProducto), sucursales: e.asignaciones.filter(a => a.idProducto === idProducto) },
  })) }))
  const lectura = mock.method(e.db.extra, 'findMany', async ({ where, select }: {
    where: Filtro; select: { productos: { where: Filtro } }
  }) => extras.filter(extra => coincideFiltro(extra, where)).map(extra => ({
    ...extra, productos: extra.productos.filter(p => coincideFiltro(p, select.productos.where)).map(p => ({ idProducto: p.idProducto })),
  })))
  try {
    const respuesta = await e.controlador().listarExtras(request(undefined, '?idSucursal=2'))
    assert.equal(respuesta.status, 200)
    const datos = await respuesta.json()
    assert.deepEqual(datos.productos.map((p: { idProducto: number }) => p.idProducto), [1])
    assert.deepEqual(datos.extras.map((p: { idExtra: number }) => p.idExtra), [1])
    assert.deepEqual(datos.extras[0].productos, [{ idProducto: 1 }])
    assert.equal(e.escrituras(), 0)
    e.asignaciones[0].disponible = false
    const retirados = await (await e.controlador().listarExtras(request())).json()
    assert.deepEqual(retirados.productos, [])
    assert.deepEqual(retirados.extras, [])
    e.asignaciones[0].disponible = true
    e.usuario.rol.nombre = 'admin'
    const globales = await (await e.controlador().listarExtras(request())).json()
    assert.deepEqual(globales.extras.map((p: { idExtra: number }) => p.idExtra), [1, 2, 3, 4])
    assert.deepEqual(globales.extras[0].productos, [{ idProducto: 1 }, { idProducto: 2 }])
    e.usuario.rol.nombre = 'empleado'
    assert.equal((await e.controlador().listarExtras(request())).status, 403)
  } finally {
    lectura.mock.restore()
  }
})

test('consultar extras requiere sesión, usuario habilitado y sucursal activa para el supervisor', async () => {
  const e = escenario()
  assert.equal((await e.controlador(false).listarExtras(request())).status, 401)
  e.usuario.activo = false
  assert.equal((await e.controlador().listarExtras(request())).status, 403)
  e.usuario.activo = true; e.usuario.debeCambiarContrasena = true
  assert.equal((await e.controlador().listarExtras(request())).status, 403)
  e.usuario.debeCambiarContrasena = false; e.usuario.idSucursal = null
  assert.equal((await e.controlador().listarExtras(request())).status, 403)
  e.usuario.idSucursal = 1; e.usuario.sucursal.activa = false
  assert.equal((await e.controlador().listarExtras(request())).status, 403)
})

test('sin sesión, cuenta deshabilitada o contraseña pendiente no se cambia disponibilidad', async () => {
  const e = escenario()
  assert.equal((await e.controlador(false).cambiarDisponibilidad(request({ disponible: false }), '1')).status, 401)
  e.usuario.activo = false
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')).status, 403)
  e.usuario.activo = true; e.usuario.debeCambiarContrasena = true
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')).status, 403)
  assert.equal(e.escrituras(), 0)
})

test('el supervisor sin sucursal o con sucursal inactiva no obtiene el catálogo', async () => {
  const e = escenario()
  e.usuario.idSucursal = null
  assert.equal((await e.controlador().listar(request())).status, 403)
  e.usuario.idSucursal = 1; e.usuario.sucursal.activa = false
  assert.equal((await e.controlador().listar(request())).status, 403)
})

test('el listado fuerza la sucursal de la base y no filtra productos pausados', async () => {
  const e = escenario()
  e.asignaciones[0].pausadoLocal = true
  const respuesta = await e.controlador().listar(request())
  assert.equal(respuesta.status, 200)
  const datos = await respuesta.json()
  assert.deepEqual(datos.productos.map((p: { idProducto: number }) => p.idProducto), [1])
  assert.equal(datos.total, 1)
  assert.equal(datos.productos[0].sucursales.length, 1)
  assert.equal(datos.productos[0].sucursales[0].pausadoLocal, true)
  assert.deepEqual(datos.sucursales.map((s: { idSucursal: number }) => s.idSucursal), [1])
  assert.deepEqual(datos.extras, []); assert.deepEqual(datos.productosParaCombo, [])
  assert.equal((await e.controlador().listar(request(undefined, '?idSucursal=2'))).status, 403)
})

test('obtener e historial rechazan productos ajenos o retirados por el administrador', async () => {
  const e = escenario()
  for (const id of ['2', '3']) {
    assert.equal((await e.controlador().obtener(request(), id)).status, 404)
    assert.equal((await e.controlador().historialPrecios(request(), id)).status, 404)
  }
  const datos = await (await e.controlador().obtener(request(), '1')).json()
  assert.equal(datos.producto.sucursales.length, 1)
})

test('pausar y reanudar afecta únicamente a la sucursal propia, sin tocar precio ni asignación', async () => {
  const e = escenario()
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')).status, 200)
  assert.equal(e.asignaciones[0].pausadoLocal, true)
  assert.equal(e.asignaciones[1].pausadoLocal, false)
  assert.equal(e.asignaciones[0].disponible, true)
  assert.equal(e.productos[0].precio, 1000); assert.equal(e.productos[0].activo, true)
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: true }), '1')).status, 200)
  assert.equal(e.asignaciones[0].pausadoLocal, false)
})

test('no se pausa otra sucursal ni un producto sin asignación central', async () => {
  const e = escenario()
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false, idSucursal: 2 }), '1')).status, 403)
  for (const id of ['2', '3', '999']) assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), id)).status, 404)
  assert.equal(e.escrituras(), 0)
})

test('la pausa rechaza datos inválidos, campos globales y solicitudes de otro origen', async () => {
  const e = escenario()
  for (const datos of [null, [], {}, { disponible: 'false' }, { disponible: true, precio: 9 }, { disponible: true, idSucursal: 0 }, { disponible: true, activo: true }]) {
    assert.equal((await e.controlador().cambiarDisponibilidad(request(datos), '1')).status, 400)
  }
  const ajena = request({ disponible: false }); ajena.headers.set('origin', 'https://otro.example')
  assert.equal((await e.controlador().cambiarDisponibilidad(ajena, '1')).status, 403)
  assert.equal(e.escrituras(), 0)
})

test('el supervisor reactiva un producto dado de baja solo para su sucursal', async () => {
  const e = escenario()
  e.productos[0].activo = false
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: true }), '1')).status, 200)
  assert.equal(e.productos[0].activo, true)
  for (const fila of e.asignaciones.filter(a => a.idProducto === 1)) {
    assert.equal(fila.pausadoLocal, fila.idSucursal !== e.usuario.idSucursal)
  }
})

test('una categoría inactiva o un producto dado de baja no cambian desde una pausa', async () => {
  const e = escenario()
  e.productos[0].activo = false
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')).status, 404)
  e.productos[0].categoria.activa = false
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: true }), '1')).status, 404)
  assert.equal(e.escrituras(), 0)
})

test('el administrador conserva la pausa al editar precio y reasignar sucursales', async () => {
  const e = escenario()
  e.asignaciones[0].pausadoLocal = true; e.usuario.rol.nombre = 'admin'
  assert.equal((await e.controlador().editar(request({ precio: 1500, idSucursales: [1, 2] }), '1')).status, 200)
  assert.equal(e.productos[0].precio, 1500)
  assert.equal(e.asignaciones[0].pausadoLocal, true)
  assert.equal(e.asignaciones[1].pausadoLocal, false)
})

test('el administrador puede ajustar una pausa indicando sucursal, el empleado no', async () => {
  const e = escenario()
  e.usuario.rol.nombre = 'admin'
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')).status, 400)
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: false, idSucursal: 2 }), '1')).status, 200)
  assert.equal(e.asignaciones[0].pausadoLocal, false); assert.equal(e.asignaciones[1].pausadoLocal, true)
  e.usuario.rol.nombre = 'empleado'
  assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: true, idSucursal: 2 }), '1')).status, 403)
})

test('los combos excluyen opciones pausadas y quedan no disponibles si una parte se vacía', () => {
  const opcion = (pausadoLocal: boolean) => ({
    idOpcion: 1, idProducto: 1, idVariacion: null, recargo: 0, predeterminada: true,
    producto: { nombre: 'Hamburguesa', activo: true, categoria: { activa: true }, sucursales: [{ disponible: true, pausadoLocal }] },
    variacion: null,
  })
  const filas: Prisma.ComboGrupoGetPayload<ReturnType<typeof gruposComboDe>>[] = [
    { idGrupo: 1, nombre: 'Principal', cantidad: 1, permiteCombinar: false, sinRecargo: false, categoria: null, opciones: [opcion(true)] },
  ]
  assert.equal(comboDisponible(gruposVigentes(filas)), false)
  filas[0].opciones = [opcion(false)]
  assert.equal(comboDisponible(gruposVigentes(filas)), true)
})

async function listado(e: ReturnType<typeof escenario>, query: string) {
  const respuesta = await e.controlador().listar(request(undefined, query))
  assert.equal(respuesta.status, 200)
  return await respuesta.json() as {
    productos: { idProducto: number; disponibleEnSucursal?: boolean; _count?: unknown }[]; total: number
  }
}

test('al pausar sale de disponibles y aparece en no disponibles solo en la sucursal afectada', async () => {
  const e = escenario()
  assert.deepEqual((await listado(e, '?estado=activos')).productos.map(p => p.idProducto), [1])
  await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '1')
  assert.equal((await listado(e, '?estado=activos')).total, 0)
  const pausados = await listado(e, '?estado=inactivos')
  assert.equal(pausados.total, 1); assert.equal(pausados.productos[0].idProducto, 1)
  assert.equal(pausados.productos[0].disponibleEnSucursal, false)
  assert.equal('_count' in pausados.productos[0], false)
  e.usuario.idSucursal = 2
  assert.deepEqual((await listado(e, '?estado=activos')).productos.map(p => p.idProducto), [1, 2])
  assert.equal((await listado(e, '?estado=inactivos')).total, 0)
})

test('quitar la pausa devuelve el producto a disponibles sin alterar el estado global', async () => {
  const e = escenario(); e.asignaciones[0].pausadoLocal = true
  await e.controlador().cambiarDisponibilidad(request({ disponible: true }), '1')
  const activos = await listado(e, '?estado=activos')
  assert.equal(activos.total, 1); assert.equal(activos.productos[0].disponibleEnSucursal, true)
  assert.equal((await listado(e, '?estado=inactivos')).total, 0)
  assert.equal(e.productos[0].activo, true)
})

test('producto o categoría inactivos aparecen en no disponibles y no se confunden con una pausa', async () => {
  for (const atributo of ['producto', 'categoria']) {
    const e = escenario()
    if (atributo === 'producto') e.productos[0].activo = false
    else e.productos[0].categoria.activa = false
    assert.equal((await listado(e, '?estado=activos')).total, 0)
    const inactivos = await listado(e, '?estado=inactivos')
    assert.equal(inactivos.total, 1); assert.equal(inactivos.productos[0].disponibleEnSucursal, false)
    assert.equal(e.asignaciones[0].pausadoLocal, false)
    assert.equal((await e.controlador().cambiarDisponibilidad(request({ disponible: true }), '1')).status, atributo === 'producto' ? 200 : 404)
  }
})

test('el filtro del administrador conserva el estado global aunque existan pausas locales', async () => {
  const e = escenario(); e.usuario.rol.nombre = 'admin'
  e.asignaciones[0].pausadoLocal = true; e.productos[1].activo = false
  assert.deepEqual((await listado(e, '?estado=activos')).productos.map(p => p.idProducto), [1, 3])
  assert.deepEqual((await listado(e, '?estado=inactivos')).productos.map(p => p.idProducto), [2])
})

test('búsqueda, categoría, paginación y conteo usan la misma disponibilidad local', async () => {
  const e = escenario(); e.asignaciones[0].pausadoLocal = true
  e.asignaciones[3].disponible = true; e.asignaciones[3].pausadoLocal = true
  const segunda = await listado(e, '?estado=inactivos&pagina=2&limite=1')
  assert.equal(segunda.total, 2); assert.deepEqual(segunda.productos.map(p => p.idProducto), [3])
  const buscado = await listado(e, '?estado=inactivos&idCategoria=1&busqueda=Producto%201')
  assert.equal(buscado.total, 1); assert.deepEqual(buscado.productos.map(p => p.idProducto), [1])
})

test('el combo sin opciones vendibles pasa a no disponibles y conserva el estado de otra sucursal', async () => {
  const e = escenario()
  e.asignaciones.push({ idProducto: 2, idSucursal: 1, disponible: true, pausadoLocal: false })
  e.productos[0].gruposCombo = [{ nombre: 'Principal', cantidad: 1, opciones: [{ idProducto: 2 }] }]
  assert.equal((await listado(e, '?estado=activos')).total, 2)
  await e.controlador().cambiarDisponibilidad(request({ disponible: false }), '2')
  assert.equal((await listado(e, '?estado=activos')).total, 0)
  const inactivos = await listado(e, '?estado=inactivos')
  assert.equal(inactivos.total, 2); assert.ok(inactivos.productos.every(p => p.disponibleEnSucursal === false))
  e.usuario.idSucursal = 2
  assert.equal((await listado(e, '?estado=activos')).total, 2)
})

test('el filtro del combo contempla variaciones inactivas y partes vacías', async () => {
  const e = escenario()
  e.asignaciones.push({ idProducto: 2, idSucursal: 1, disponible: true, pausadoLocal: false })
  const opcion = { idProducto: 2, idVariacion: 9, variacion: { disponible: false } }
  e.productos[0].gruposCombo = [{ nombre: 'Principal', cantidad: 1, opciones: [opcion] }]
  assert.deepEqual((await listado(e, '?estado=inactivos')).productos.map(p => p.idProducto), [1])
  opcion.variacion.disponible = true
  assert.equal((await listado(e, '?estado=inactivos')).total, 0)
  e.productos[0].gruposCombo.push({ nombre: 'Bebida', cantidad: 1, opciones: [] })
  assert.deepEqual((await listado(e, '?estado=inactivos')).productos.map(p => p.idProducto), [1])
})

test('una docena surtida se puede vender mientras quede algún sabor en el local', async () => {
  const e = escenario()
  e.productos[0].gruposCombo = [{
    nombre: 'Empanadas', cantidad: 12, opciones: [], idCategoria: 6,
    categoria: { activa: true, productos: [{ activo: true, gruposCombo: [], sucursales: [{ idSucursal: 1, disponible: true, pausadoLocal: false }] }] },
  } as unknown as GrupoPrueba]
  assert.equal(coincideFiltro({ ...e.productos[0].gruposCombo[0] }, grupoSinOpcionesEn(1)), false)
  assert.equal(coincideFiltro({ ...e.productos[0].gruposCombo[0] }, grupoSinOpcionesEn(2)), true)
})
