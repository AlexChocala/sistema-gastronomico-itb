import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Prisma, PrismaClient } from '@prisma/client'
import { consultarRetiros, registrarRetiro } from '../src/lib/caja/retiros'
import { cerrarTurno, efectivoRetiradoEnTurno } from '../src/lib/caja/turnos'
import { MAX_MONTO_RETIRO, montoRetiroDesdeTexto, puedeRegistrarRetiro, saldoEfectivo, validarRetiro } from '../src/lib/caja/retiros-reglas'
import { ErrorPedido } from '../src/lib/pedidos/pedidos-validacion'
import { PESTANAS } from '../src/lib/reportes/pestanas'
import { generarDatosDeEjemplo } from '../src/lib/reportes/datos-de-ejemplo'
import type { DatosReportes } from '../src/lib/reportes/tipos'

const referencia = (n = 1) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const datos = (monto = 3000, n = 1) => ({ idCaja: 1, idTurno: 10, monto, motivo: 'Pago a proveedor', referencia: referencia(n), pin: '1234' })
const personal = { idUsuario: 1, idSucursal: 1 }
const errorEstado = (estado: number) => (e: unknown) => e instanceof ErrorPedido && e.estado === estado

function escenario() {
  const usuarios = [
    { idUsuario: 1, nombre: 'Supervisor', apellido: 'Uno', activo: true, debeCambiarContrasena: false, idSucursal: 1 as number | null, sucursal: { activa: true }, rol: { nombre: 'supervisor' } },
    { idUsuario: 2, nombre: 'Supervisor', apellido: 'Dos', activo: true, debeCambiarContrasena: false, idSucursal: 2 as number | null, sucursal: { activa: true }, rol: { nombre: 'supervisor' } },
    { idUsuario: 3, nombre: 'Empleado', apellido: 'Uno', activo: true, debeCambiarContrasena: false, idSucursal: 1 as number | null, sucursal: { activa: true }, rol: { nombre: 'empleado' } },
    { idUsuario: 4, nombre: 'Admin', apellido: 'Uno', activo: true, debeCambiarContrasena: false, idSucursal: null as number | null, sucursal: null, rol: { nombre: 'admin' } },
  ]
  let modo = 'grande'
  const turno = { idTurno: 10, idCaja: 1, montoInicial: 10000, fechaCierre: null as Date | null, caja: { idSucursal: 1, activa: true, sucursal: { activa: true } } }
  type Retiro = ReturnType<typeof datos> & { idRetiro: number; idUsuario: number; fecha: Date }
  let registros: Retiro[] = []
  let saldoGuardado: { efectivoEsperado: number; efectivoContado: number } | null = null
  const aislamientos: string[] = []
  const pagos = [
    { monto: 2000, metodo: 'efectivo', estadoPedido: 'entregado' },
    { monto: 9000, metodo: 'transferencia', estadoPedido: 'entregado' },
    { monto: 5000, metodo: 'efectivo', estadoPedido: 'cancelado' },
  ]
  const presentar = (r: Retiro) => ({ ...r, usuario: usuarios.find(u => u.idUsuario === r.idUsuario)! })
  let cola = Promise.resolve()
  const doble = {
    usuario: { findUnique: async ({ where }: { where: { idUsuario: number } }) => structuredClone(usuarios.find(u => u.idUsuario === where.idUsuario) ?? null) },
    negocio: { findUnique: async () => ({ modo }) },
    turnoCaja: {
      findFirst: async ({ where }: { where: { idTurno?: number; idCaja?: number; fechaCierre?: null; caja?: { idSucursal: number; activa?: boolean; sucursal?: { activa: boolean } } } }) => {
        if (where.idCaja !== undefined && where.idCaja !== turno.idCaja) return null
        if (where.idTurno !== undefined && where.idTurno !== turno.idTurno) return null
        if (where.fechaCierre === null && turno.fechaCierre !== null) return null
        if (where.caja?.idSucursal !== undefined && where.caja.idSucursal !== turno.caja.idSucursal) return null
        if (where.caja?.activa && !turno.caja.activa) return null
        if (where.caja?.sucursal?.activa && !turno.caja.sucursal.activa) return null
        return structuredClone(turno)
      },
      updateMany: async ({ data }: { data: { fechaCierre: Date; efectivoEsperado: number; efectivoContado: number } }) => {
        if (turno.fechaCierre !== null) return { count: 0 }
        turno.fechaCierre = data.fechaCierre
        saldoGuardado = { efectivoEsperado: data.efectivoEsperado, efectivoContado: data.efectivoContado }
        return { count: 1 }
      },
    },
    pago: { aggregate: async ({ where }: { where: { metodo: string; pedido: { estadoPedido: { not: string } } } }) => ({
      _sum: { monto: pagos.filter(p => p.metodo === where.metodo && p.estadoPedido !== where.pedido.estadoPedido.not).reduce((s, p) => s + p.monto, 0) },
    }) },
    retiroCaja: {
      findUnique: async ({ where }: { where: { referencia: string } }) => {
        const r = registros.find(r => r.referencia === where.referencia)
        return r ? structuredClone(presentar(r)) : null
      },
      aggregate: async ({ where }: { where: { idTurno: number } }) => ({ _sum: { monto: registros.filter(r => r.idTurno === where.idTurno).reduce((s, r) => s + r.monto, 0) } }),
      findMany: async ({ where, take }: { where: { idTurno: number }; take: number }) => registros.filter(r => r.idTurno === where.idTurno).slice().reverse().slice(0, take).map(presentar),
      create: async ({ data }: { data: Omit<Retiro, 'idRetiro' | 'fecha' | 'idCaja' | 'pin'> }) => {
        if (registros.some(r => r.referencia === data.referencia)) throw { code: 'P2002' }
        const r: Retiro = { ...data, idCaja: 1, pin: '', idRetiro: registros.length + 1, fecha: new Date('2026-12-08T18:00:00Z') }
        registros.push(r)
        return presentar(r)
      },
    },
    $transaction: async <T>(accion: (tx: Prisma.TransactionClient) => Promise<T>, opciones: { isolationLevel: string }) => {
      aislamientos.push(opciones.isolationLevel)
      const anterior = cola
      let liberar!: () => void
      cola = new Promise<void>(res => { liberar = res })
      await anterior
      const copia = structuredClone({ registros, cierre: turno.fechaCierre, saldoGuardado })
      try { return await accion(doble as unknown as Prisma.TransactionClient) }
      catch (e) { registros = copia.registros; turno.fechaCierre = copia.cierre; saldoGuardado = copia.saldoGuardado; throw e }
      finally { liberar() }
    },
  }
  return { db: doble as unknown as PrismaClient, usuarios, turno, pagos, aislamientos,
    modo: (nuevo: string) => { modo = nuevo }, registros: () => registros, cierre: () => saldoGuardado,
  }
}

test('retiros: permisos por rol y modo', () => {
  for (const modo of ['emprendedor', 'chico', 'grande'] as const) {
    assert.equal(puedeRegistrarRetiro('supervisor', modo), true)
    assert.equal(puedeRegistrarRetiro('empleado', modo), false)
    assert.equal(puedeRegistrarRetiro('admin', modo), modo !== 'grande')
    assert.equal(puedeRegistrarRetiro('otro', modo), false)
  }
})

test('retiros: valida monto positivo, centavos, motivo, turno y referencia', () => {
  assert.deepEqual(validarRetiro({ ...datos(0.01), motivo: '  Pago   proveedor  ' }).motivo, 'Pago proveedor')
  assert.equal(validarRetiro(datos(MAX_MONTO_RETIRO)).monto, MAX_MONTO_RETIRO)
  for (const cambio of [
    { monto: 0 }, { monto: -1 }, { monto: Infinity }, { monto: NaN }, { monto: '100' }, { monto: 1.001 }, { monto: MAX_MONTO_RETIRO + 1 },
    { motivo: '' }, { motivo: 'ab' }, { motivo: 'a'.repeat(51) }, { motivo: null }, { idCaja: 0 }, { idTurno: 1.5 }, { idTurno: 2147483648 },
    { referencia: 'x' }, { referencia: null }, { pin: 1234 }, { pin: '12' }, { idUsuario: 4 }, { fecha: 'inventada' },
  ]) assert.throws(() => validarRetiro({ ...datos(), ...cambio }), errorEstado(400))
  for (const cuerpo of [null, [], 'x']) assert.throws(() => validarRetiro(cuerpo), errorEstado(400))
})

test('retiros: registra responsable, fecha, motivo y efectivo correcto, sin tocar pagos', async () => {
  const e = escenario(), pagos = structuredClone(e.pagos)
  const antes = await consultarRetiros(e.db, personal, 1, 10)
  assert.equal(antes.efectivoDisponible, 12000)
  const resultado = await registrarRetiro(e.db, personal, 1, datos())
  assert.equal(resultado.repetido, false)
  assert.equal(resultado.retiro.responsable, 'Supervisor Uno')
  assert.equal(resultado.retiro.fecha, '2026-12-08T18:00:00.000Z')
  assert.equal(resultado.retiro.motivo, 'Pago a proveedor')
  const despues = await consultarRetiros(e.db, personal, 1, 10)
  assert.equal(despues.totalRetirado, 3000)
  assert.equal(despues.efectivoDisponible, 9000)
  assert.equal(despues.retiros.length, 1)
  assert.deepEqual(e.pagos, pagos)
})

test('retiros: espera cada consulta de la misma conexión antes de enviar la siguiente', async () => {
  const e = escenario()
  let pendientes = 0
  type Consulta = (...args: unknown[]) => Promise<unknown>
  const objetivos = [
    [e.db.retiroCaja, 'findMany'], [e.db.retiroCaja, 'aggregate'], [e.db.pago, 'aggregate'],
  ] as const
  for (const [delegado, metodo] of objetivos) {
    const objeto = delegado as unknown as Record<string, Consulta>
    const original = objeto[metodo]
    objeto[metodo] = async (...args) => {
      assert.equal(pendientes, 0, 'No enviar consultas simultáneas sobre una misma conexión')
      pendientes++
      try { await Promise.resolve(); return await original(...args) }
      finally { pendientes-- }
    }
  }
  assert.equal((await consultarRetiros(e.db, personal, 1, 10)).efectivoDisponible, 12000)
  assert.equal(pendientes, 0)
})

test('retiros: el mismo reintento se registra una sola vez, incluso después del cierre', async () => {
  const e = escenario()
  await registrarRetiro(e.db, personal, 1, datos())
  assert.equal((await registrarRetiro(e.db, personal, 1, datos())).repetido, true)
  await cerrarTurno(e.db, { idSucursal: 1, idCaja: 1, efectivoContado: 9000, idUsuario: 1 })
  assert.equal((await registrarRetiro(e.db, personal, 1, datos())).repetido, true)
  assert.equal(e.registros().length, 1)
})

test('retiros: una referencia usada no permite cambiar el monto, motivo o responsable', async () => {
  const e = escenario()
  await registrarRetiro(e.db, personal, 1, datos())
  for (const cambio of [{ monto: 100 }, { motivo: 'Otro gasto' }, { idTurno: 11 }, { idCaja: 2 }]) {
    await assert.rejects(registrarRetiro(e.db, personal, 1, { ...datos(), ...cambio }), errorEstado(409))
  }
  e.usuarios[2].rol.nombre = 'supervisor'
  await assert.rejects(registrarRetiro(e.db, personal, 3, datos()), errorEstado(409))
  assert.equal(e.registros().length, 1)
})

test('retiros: rechaza empleado tanto en sesión como en el PIN del responsable', async () => {
  const e = escenario()
  await assert.rejects(registrarRetiro(e.db, { ...personal, idUsuario: 3 }, 1, datos()), errorEstado(403))
  await assert.rejects(registrarRetiro(e.db, personal, 3, datos()), errorEstado(403))
  await assert.rejects(consultarRetiros(e.db, { ...personal, idUsuario: 3 }, 1, 10), errorEstado(403))
  assert.equal(e.registros().length, 0)
})

test('retiros: supervisor no accede a otra sucursal ni puede usar un PIN de otro local', async () => {
  const e = escenario()
  await assert.rejects(registrarRetiro(e.db, { ...personal, idSucursal: 2 }, 1, datos()), errorEstado(403))
  await assert.rejects(registrarRetiro(e.db, personal, 2, datos()), errorEstado(403))
  await assert.rejects(consultarRetiros(e.db, { ...personal, idUsuario: 2 }, 1, 10), errorEstado(403))
  assert.equal(e.registros().length, 0)
})

test('retiros: relee permisos, cuentas activas y contraseña antes de escribir', async () => {
  for (const cambio of ['inactivo', 'clave', 'local', 'rol']) {
    const e = escenario()
    if (cambio === 'inactivo') e.usuarios[0].activo = false
    if (cambio === 'clave') e.usuarios[0].debeCambiarContrasena = true
    if (cambio === 'local') e.usuarios[0].sucursal!.activa = false
    if (cambio === 'rol') e.usuarios[0].rol.nombre = 'empleado'
    await assert.rejects(registrarRetiro(e.db, personal, 1, datos()), errorEstado(403))
    assert.equal(e.registros().length, 0)
  }
})

test('retiros: administrador solo registra en emprendedor y equipo chico', async () => {
  for (const modo of ['emprendedor', 'chico', 'grande']) {
    const e = escenario(); e.modo(modo)
    const accion = registrarRetiro(e.db, { ...personal, idUsuario: 4 }, 4, datos())
    if (modo === 'grande') await assert.rejects(accion, errorEstado(403))
    else assert.equal((await accion).retiro.responsable, 'Admin Uno')
  }
})

test('retiros: no permite superar el efectivo ni usar transferencias o pagos cancelados', async () => {
  const e = escenario()
  await assert.rejects(registrarRetiro(e.db, personal, 1, datos(12000.01)), errorEstado(409))
  await registrarRetiro(e.db, personal, 1, datos(12000))
  await assert.rejects(registrarRetiro(e.db, personal, 1, datos(0.01, 2)), errorEstado(409))
  assert.equal((await consultarRetiros(e.db, personal, 1, 10)).efectivoDisponible, 0)
})

test('retiros: caja cerrada, otra caja, otro turno o sucursal inactiva no admiten salidas', async () => {
  for (const cambio of ['cerrada', 'caja', 'turno', 'local']) {
    const e = escenario(), d = datos()
    if (cambio === 'cerrada') e.turno.fechaCierre = new Date()
    if (cambio === 'caja') d.idCaja = 2
    if (cambio === 'turno') d.idTurno = 11
    if (cambio === 'local') e.turno.caja.sucursal.activa = false
    await assert.rejects(registrarRetiro(e.db, personal, 1, d), errorEstado(409))
    assert.equal(e.registros().length, 0)
  }
})

test('retiros: cerrar descuenta las salidas y deja el arqueo correcto', async () => {
  const e = escenario()
  await registrarRetiro(e.db, personal, 1, datos(3000))
  await registrarRetiro(e.db, personal, 1, datos(500, 2))
  const cierre = await cerrarTurno(e.db, { idSucursal: 1, idCaja: 1, efectivoContado: 8400, idUsuario: 1 })
  assert.deepEqual(cierre, { efectivoRetirado: 3500, efectivoEsperado: 8500, efectivoContado: 8400, diferencia: -100 })
  assert.deepEqual(e.cierre(), { efectivoEsperado: 8500, efectivoContado: 8400 })
  assert.equal(await efectivoRetiradoEnTurno(e.db, 10), 3500)
  assert.equal(e.aislamientos.filter(i => i === 'Serializable').length, 3)
})

test('retiros: dos solicitudes del mismo retiro no descuentan dos veces', async () => {
  const e = escenario()
  const r = await Promise.all([registrarRetiro(e.db, personal, 1, datos()), registrarRetiro(e.db, personal, 1, datos())])
  assert.deepEqual(r.map(r => r.repetido), [false, true])
  assert.equal(e.registros().length, 1)
})

test('retiros: con operaciones serializadas no se retira más de lo disponible', async () => {
  const e = escenario()
  const r = await Promise.allSettled([registrarRetiro(e.db, personal, 1, datos(7000)), registrarRetiro(e.db, personal, 1, datos(7000, 2))])
  assert.equal(r.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(e.registros().length, 1)
  assert.ok(e.aislamientos.every(i => i === 'Serializable'))
})

test('retiros: un cierre concurrente incluye el retiro o impide registrarlo si cerró primero', async () => {
  const primeroRetiro = escenario()
  const conRetiro = await Promise.all([
    registrarRetiro(primeroRetiro.db, personal, 1, datos()),
    cerrarTurno(primeroRetiro.db, { idSucursal: 1, idCaja: 1, efectivoContado: 9000, idUsuario: 1 }),
  ])
  assert.equal(conRetiro[1].efectivoEsperado, 9000)
  const primeroCierre = escenario()
  const conCierre = await Promise.allSettled([
    cerrarTurno(primeroCierre.db, { idSucursal: 1, idCaja: 1, efectivoContado: 12000, idUsuario: 1 }),
    registrarRetiro(primeroCierre.db, personal, 1, datos()),
  ])
  assert.equal(conCierre[0].status, 'fulfilled')
  assert.equal(conCierre[1].status, 'rejected')
  assert.equal(primeroCierre.registros().length, 0)
})

test('retiros: el historial conserva los últimos 50 y el total de todo el turno', async () => {
  const e = escenario()
  for (let i = 1; i <= 51; i++) await registrarRetiro(e.db, personal, 1, datos(1, i))
  const listado = await consultarRetiros(e.db, personal, 1, 10)
  assert.equal(listado.retiros.length, 50)
  assert.equal(listado.retiros[0].idRetiro, 51)
  assert.equal(listado.totalRetirado, 51)
})

test('retiros: redondea el saldo al centavo sin alterar el efectivo cobrado', () => {
  assert.equal(saldoEfectivo(0.1, 0.2, 0.1), 0.2)
})

test('retiros: el monto escrito con coma conserva los centavos y no aumenta cien veces', () => {
  assert.equal(montoRetiroDesdeTexto('1500,50'), 1500.5)
  assert.equal(montoRetiroDesdeTexto('1500.50'), 1500.5)
  assert.equal(montoRetiroDesdeTexto(' 1500 '), 1500)
  for (const texto of ['', '1.500', '1.500,50', '1500,', '1e3', '-100', '12abc']) assert.equal(Number.isNaN(montoRetiroDesdeTexto(texto)), true)
})

test('retiros: Reportes y sus exportaciones muestran monto, motivo, responsable y fecha', () => {
  const d: DatosReportes = generarDatosDeEjemplo({ desde: '2026-12-08', hasta: '2026-12-08', sucursal: 1, agrupacion: 'dia' })
  d.turnos = [{ idTurno: 10, caja: 'Caja 1', sucursal: 'Avellaneda', abrio: 'Supervisor Uno', cerro: null, cerroOtraPersona: null,
    apertura: '2026-12-08T15:00', cierre: null, montoInicial: 10000, efectivoCobrado: 2000, transferenciaCobrada: 9000,
    efectivoRetirado: 3000, retiros: [{ monto: 3000, motivo: 'Pago a proveedor', fecha: '2026-12-08T15:00', responsable: 'Supervisor Uno' }],
    efectivoEsperado: null, efectivoContado: null, diferencia: null }]
  const p = PESTANAS.find(p => p.id === 'turnos')!
  const fila = p.filas(d, 'dia')[0]
  assert.equal(fila[p.columnas.findIndex(c => c.titulo === 'Retiros de efectivo')], 3000)
  assert.equal(p.columnas.some(c => c.titulo === 'Detalle de retiros'), false)
  d.retiros = [{ idRetiro: 1, idTurno: 10, idCaja: 1, idUsuario: 1, fecha: '2026-12-08T15:00', caja: 'Caja 1', sucursal: 'Avellaneda', responsable: 'Supervisor Uno', motivo: 'Pago a proveedor', monto: 3000 }]
  const tablaRetiros = PESTANAS.find(p => p.id === 'retiros')!
  const filaRetiro = tablaRetiros.filas(d, 'dia')[0]
  assert.equal(filaRetiro.length, tablaRetiros.columnas.length)
  assert.equal(filaRetiro[tablaRetiros.columnas.findIndex(c => c.titulo === 'Responsable')], 'Supervisor Uno')
  assert.equal(filaRetiro[tablaRetiros.columnas.findIndex(c => c.titulo === 'Motivo')], 'Pago a proveedor')
  assert.equal(filaRetiro[tablaRetiros.columnas.findIndex(c => c.titulo === 'Monto')], 3000)
  assert.match(String(filaRetiro[0]), /15:00/)
})

test('retiros: acepta 50 caracteres y rechaza 51 sin truncar el motivo', () => {
  assert.equal(validarRetiro({ ...datos(), motivo: 'a'.repeat(50) }).motivo.length, 50)
  assert.throws(() => validarRetiro({ ...datos(), motivo: 'a'.repeat(51) }), /50 caracteres/)
})
