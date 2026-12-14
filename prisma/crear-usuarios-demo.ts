import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import { PrismaClient, type Prisma } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { excesoUsuarios } from '../src/lib/negocio/limites-modo'
import { obtenerModo } from '../src/lib/negocio/modo'
import { validarUsuario } from '../src/lib/usuarios/usuarios-validacion'

// Utilidad puntual para la demo. Nunca cambia cuentas ni contraseñas existentes.
// Sin --aplicar solo consulta; las dos altas se guardan juntas o ninguna.
const destinos = [
  { sucursal: 'Palermo', email: 'empleado.demo.palermo@example.invalid' },
  { sucursal: 'Lanús', email: 'empleado.demo.lanus@example.invalid' },
] as const
class ErrorCarga extends Error {}
const normalizar = (valor: string) => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const argumentos = process.argv.slice(2)
const aplicar = argumentos.includes('--aplicar')
const conexion = process.env.DIRECT_URL ?? process.env.DATABASE_URL
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: conexion }) })

async function preparar(tx: Prisma.TransactionClient) {
  if (await obtenerModo(tx) === 'emprendedor') throw new ErrorCarga('El modo Emprendedor no permite empleados. No se cambió el modo ni se creó ninguna cuenta.')
  const rol = await tx.rol.findUnique({ where: { nombre: 'empleado' }, select: { idRol: true } })
  if (!rol) throw new ErrorCarga('Falta configurar el rol Empleado.')
  const sucursales = await tx.sucursal.findMany({ where: { activa: true }, select: { idSucursal: true, nombre: true } })
  const plan = []
  for (const destino of destinos) {
    const coincidencias = sucursales.filter(s => normalizar(s.nombre) === normalizar(destino.sucursal))
    if (coincidencias.length !== 1) throw new ErrorCarga(`Debe existir una sola sucursal activa llamada ${destino.sucursal}. No se creó ninguna cuenta.`)
    const sucursal = coincidencias[0]
    const existentes = await tx.usuario.findMany({
      where: { email: { equals: destino.email, mode: 'insensitive' } },
      select: { idUsuario: true, nombre: true, apellido: true, activo: true, idRol: true, idSucursal: true, debeCambiarContrasena: true },
    })
    const existente = existentes[0]
    if (existentes.length > 1 || (existente && (existente.nombre !== 'Empleado Demo' || existente.apellido !== destino.sucursal || !existente.activo || existente.idRol !== rol.idRol || existente.idSucursal !== sucursal.idSucursal))) {
      throw new ErrorCarga(`El email de prueba de ${destino.sucursal} ya pertenece a otra cuenta o tiene una configuración diferente. Revisalo en Usuarios; no se modificó.`)
    }
    const datos = validarUsuario({ nombre: 'Empleado Demo', apellido: destino.sucursal, email: destino.email, idRol: rol.idRol, idSucursal: sucursal.idSucursal }, false)
    plan.push({ destino, sucursal, existente, datos })
  }
  const nuevas = plan.filter(p => !p.existente).length
  if (nuevas) {
    const exceso = await excesoUsuarios(tx, nuevas)
    if (exceso) throw new ErrorCarga(exceso)
  }
  return plan
}

async function main() {
  if (argumentos.some(a => a !== '--aplicar') || argumentos.length > 1) throw new ErrorCarga('Usá el comando sin opciones para revisar o con --aplicar para crear las cuentas.')
  if (!conexion) throw new ErrorCarga('Falta configurar la conexión del proyecto.')
  const previos = await db.$transaction(tx => preparar(tx), { isolationLevel: 'Serializable' })
  if (!aplicar) {
    console.log('VISTA PREVIA: no se creará ningún usuario.')
    for (const p of previos) console.log(`${p.sucursal.nombre}: ${p.destino.email} — ${p.existente ? 'ya existe; se conservará' : 'se creará como Empleado activo'}.`)
    console.log('Las cuentas nuevas deben cambiar la contraseña temporal en su primer ingreso. Para crearlas: npx tsx prisma/crear-usuarios-demo.ts --aplicar')
    return
  }
  // Hashes fuera de la transacción. Cada cuenta recibe una clave aleatoria propia.
  const claves = new Map<string, { temporal: string; hash: string }>()
  for (const p of previos.filter(p => !p.existente)) {
    const temporal = randomBytes(18).toString('base64url')
    claves.set(p.destino.email, { temporal, hash: await bcrypt.hash(temporal, 10) })
  }
  const resultados = await db.$transaction(async tx => {
    const plan = await preparar(tx)
    const salida: { sucursal: string; email: string; temporal?: string; pendiente: boolean }[] = []
    for (const p of plan) {
      if (p.existente) {
        salida.push({ sucursal: p.sucursal.nombre, email: p.destino.email, pendiente: p.existente.debeCambiarContrasena })
        continue
      }
      const clave = claves.get(p.destino.email)
      if (!clave) throw new ErrorCarga('Los datos cambiaron durante la carga. Volvé a ejecutar el comando; no se creó ninguna cuenta.')
      await tx.usuario.create({ data: {
        nombre: p.datos.nombre!, apellido: p.datos.apellido!, email: p.datos.email!,
        idRol: p.datos.idRol!, idSucursal: p.datos.idSucursal!, activo: true,
        passwordHash: clave.hash, debeCambiarContrasena: true,
      } })
      salida.push({ sucursal: p.sucursal.nombre, email: p.destino.email, temporal: clave.temporal, pendiente: true })
    }
    return salida
  }, { isolationLevel: 'Serializable', timeout: 15000 })
  for (const r of resultados) {
    console.log(`${r.sucursal}: ${r.email} — ${r.temporal ? 'CREADO' : 'ya existía; se conservó'}.`)
    if (r.temporal) console.log(`Contraseña temporal (se muestra solo ahora): ${r.temporal}`)
    console.log(r.pendiente ? 'Ingresá con esta cuenta y cambiá su contraseña para habilitarla en la carga de pedidos.' : 'La cuenta ya completó el cambio inicial de contraseña.')
  }
  console.log('Son cuentas ficticias: no se enviaron correos. No compartas las contraseñas ni las agregues al repositorio.')
}

main().catch((error: unknown) => {
  if (error instanceof ErrorCarga) console.error(error.message)
  else {
    const codigo = typeof error === 'object' && error && 'code' in error ? String(error.code) : 'SIN_CODIGO'
    console.error('No se completó la carga; ninguna de las dos altas se guardó. Código:', codigo)
  }
  process.exitCode = 1
}).finally(() => db.$disconnect())
