import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/auth'
import { prisma } from '@/lib/db/prisma'
import { CambiarContrasenaForm } from '@/components/forms/CambiarContrasenaForm'
import { establecerContrasenaInicial, type DatosCambioContrasena } from '@/lib/auth/cambiar-contrasena'

export default async function CambiarContrasenaPage() {
  const sesion = await getServerSession(authOptions)
  if (!sesion) redirect('/acceso/login')
  const usuario = await prisma.usuario.findUnique({
    where: { idUsuario: sesion.user.idUsuario },
    select: { activo: true, debeCambiarContrasena: true },
  })
  if (!usuario?.activo) redirect('/acceso/login')
  if (!usuario.debeCambiarContrasena) redirect('/perfil?cambiarContrasena=1')

  async function actualizarContrasena(datos: DatosCambioContrasena) {
    'use server'

    // Primer ingreso: ya entró con la temporal, no se la vuelve a pedir. El servidor igual
    // exige que la cuenta tenga el cambio pendiente.
    const sesionActual = await getServerSession(authOptions)
    return establecerContrasenaInicial(prisma, sesionActual, { nueva: datos.nueva, confirmacion: datos.confirmacion })
  }

  return <CambiarContrasenaForm accion={actualizarContrasena} cambioObligatorio={usuario.debeCambiarContrasena} />
}

export const metadata = { title: 'Cambiar contraseña' }
