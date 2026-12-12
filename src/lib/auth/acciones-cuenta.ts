'use server'

import { getServerSession } from 'next-auth'
import { authOptions } from './auth'
import { prisma } from '@/lib/db/prisma'
import { cambiarContrasenaPropia, verificarContrasenaPropia, type DatosCambioContrasena } from './cambiar-contrasena'
import { destinoConSesion } from './destino-acceso'

export async function verificarMiContrasena(actual: string) {
  return verificarContrasenaPropia(prisma, await getServerSession(authOptions), actual)
}

export async function guardarMiContrasena(datos: DatosCambioContrasena) {
  return cambiarContrasenaPropia(prisma, await getServerSession(authOptions), datos)
}

export async function destinoDeMiSesion() {
  return destinoConSesion(prisma, await getServerSession(authOptions))
}
